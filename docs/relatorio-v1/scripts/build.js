const fs = require('fs');
const path = require('path');
const FIGDIR = path.resolve(__dirname, '..', 'figuras');
const {
  Document, Packer, Paragraph, TextRun, ImageRun, Table, TableRow, TableCell, WidthType, AlignmentType,
  HeadingLevel, TableOfContents, Header, Footer, PageNumber, BorderStyle, ShadingType, VerticalAlign,
} = require('docx');

const OUT = process.argv[2] || 'Relatorio-Tecnico-Agennix.docx';
const TW = 9072; // largura util: 16 cm
const MAXW = 604; // 16 cm em px (96 dpi)

/* ---------- marcacao inline ---------- */
// **negrito**  *italico*  __sublinhado__  {{codigo}}  [[pendencia]]
function runs(text, base = {}) {
  const out = [];
  const re = /(\*\*.+?\*\*|__.+?__|\{\{.+?\}\}|\[\[.+?\]\]|\*.+?\*)/g;
  let last = 0, m;
  while ((m = re.exec(text))) {
    if (m.index > last) out.push(new TextRun({ text: text.slice(last, m.index), ...base }));
    const t = m[0];
    if (t.startsWith('**')) out.push(new TextRun({ text: t.slice(2, -2), ...base, bold: true }));
    else if (t.startsWith('__')) out.push(new TextRun({ text: t.slice(2, -2), ...base, underline: {} }));
    else if (t.startsWith('{{')) out.push(new TextRun({ text: t.slice(2, -2), ...base })); // nomes de codigo em texto normal, sem fonte monoespacada
    else if (t.startsWith('[[')) out.push(new TextRun({ text: t.slice(2, -2), ...base, highlight: 'yellow' }));
    else out.push(new TextRun({ text: t.slice(1, -1), ...base, italics: true }));
    last = m.index + t.length;
  }
  if (last < text.length) out.push(new TextRun({ text: text.slice(last), ...base }));
  return out;
}

/* ---------- blocos ---------- */
const body = [];
const P = t => body.push(new Paragraph({ alignment: AlignmentType.JUSTIFIED, indent: { firstLine: 709 }, spacing: { line: 360, before: 0, after: 0 }, children: runs(t) }));
const ALINEAS = items => items.forEach(t => body.push(new Paragraph({ alignment: AlignmentType.JUSTIFIED, indent: { left: 1134, hanging: 425 }, spacing: { line: 360 }, children: runs(t) })));
const H1 = t => body.push(new Paragraph({ heading: HeadingLevel.HEADING_1, pageBreakBefore: true, children: [new TextRun(t)] }));
const H2 = t => body.push(new Paragraph({ heading: HeadingLevel.HEADING_2, children: [new TextRun(t)] }));
const H3 = t => body.push(new Paragraph({ heading: HeadingLevel.HEADING_3, children: [new TextRun(t)] }));

const caption = (t, keep = true) => new Paragraph({ alignment: AlignmentType.CENTER, keepNext: keep, keepLines: true, spacing: { line: 240, before: 240, after: 80 }, children: runs(t, { size: 20 }) });
const fonte = t => new Paragraph({ alignment: AlignmentType.CENTER, spacing: { line: 240, before: 80, after: 240 }, children: runs(t, { size: 20 }) });

let nFig = 0, nQuadro = 0;
function pngSize(file) { const b = fs.readFileSync(file); return [b.readUInt32BE(16), b.readUInt32BE(20)]; }
function FIG(title, file, { maxCm = 16, maxHcm = 14, src = 'Autoria própria (2026).' } = {}) {
  nFig++; file = path.join(FIGDIR, path.basename(file));
  const [w, h] = pngSize(file);
  let pw = Math.min(MAXW * maxCm / 16, MAXW); let ph = pw * h / w;
  const maxH = MAXW * maxHcm / 16; if (ph > maxH) { ph = maxH; pw = ph * w / h; }
  body.push(caption(`Figura ${nFig} – ${title}`));
  body.push(new Paragraph({ alignment: AlignmentType.CENTER, keepNext: true, spacing: { line: 240, before: 0, after: 0 }, children: [new ImageRun({ type: 'png', data: fs.readFileSync(file), transformation: { width: Math.round(pw), height: Math.round(ph) }, altText: { title, description: title, name: title } })] }));
  body.push(fonte(`Fonte: ${src}`));
  return nFig;
}

const border = { style: BorderStyle.SINGLE, size: 4, color: '000000' };
const borders = { top: border, bottom: border, left: border, right: border };
// keep: "manter com o proximo" em todas as linhas menos a ultima, para o Word nao quebrar o quadro entre paginas
const cellPara = (t, opts = {}) => new Paragraph({ keepNext: !!opts.keep, alignment: opts.align || AlignmentType.LEFT, spacing: { line: 240, before: 0, after: 0 }, children: runs(t, { size: 20, bold: !!opts.bold }) });
function cell(content, width, opts = {}) {
  const paras = (Array.isArray(content) ? content : [content]).map(t => cellPara(t, opts));
  return new TableCell({
    width: { size: width, type: WidthType.DXA }, borders, columnSpan: opts.span,
    shading: opts.shade ? { fill: 'D9D9D9', type: ShadingType.CLEAR, color: 'auto' } : undefined,
    margins: { top: 60, bottom: 60, left: 100, right: 100 }, verticalAlign: VerticalAlign.TOP, children: paras,
  });
}
function table(widths, header, rows) {
  const trs = [];
  if (header) trs.push(new TableRow({ tableHeader: true, cantSplit: true, children: header.map((h, i) => cell(h, widths[i], { bold: true, shade: true, keep: true })) }));
  // quadros curtos ficam inteiros; os longos podem continuar na pagina seguinte, com o cabecalho repetido
  const keepAll = rows.length <= 12;
  rows.forEach((r, k) => trs.push(new TableRow({ cantSplit: true, children: r.map((c, i) => cell(c, widths[i], { keep: keepAll && k < rows.length - 1 })) })));
  return new Table({ width: { size: TW, type: WidthType.DXA }, columnWidths: widths, rows: trs });
}
function QUADRO(title, widths, header, rows, src = 'Autoria própria (2026).') {
  nQuadro++;
  body.push(caption(`Quadro ${nQuadro} – ${title}`));
  body.push(table(widths, header, rows));
  body.push(fonte(`Fonte: ${src}`));
  return nQuadro;
}
// esquema relacional: nome, atributos (PK com __x__), lista de FKs
function REL(name, attrs, fks = []) {
  body.push(new Paragraph({ alignment: AlignmentType.LEFT, keepNext: fks.length > 0, spacing: { line: 276, before: 160, after: 0 }, children: runs(`**${name}** (${attrs})`) }));
  if (fks.length) body.push(new Paragraph({ alignment: AlignmentType.LEFT, indent: { left: 709 }, spacing: { line: 276, before: 0, after: 0 }, children: runs('Onde ' + fks.join('; ') + '.') }));
}

/* =====================================================================
   ELEMENTOS PRE-TEXTUAIS
   ===================================================================== */
const C = (t, o = {}) => new Paragraph({ alignment: AlignmentType.CENTER, spacing: { line: 360, before: o.before || 0, after: 0 }, children: runs(t, { bold: o.bold !== false }) });
const TITULO = 'AGENNIX: SISTEMA WEB MULTI-TENANT DE AGENDAMENTO COM LEMBRETES AUTOMÁTICOS POR SMS';
const AUTORES = ['VINÍCIUS MIRANDA', 'GABRIELA DE LIMA', 'JOÃO GABRIEL', 'IRMA KAROLINE'];
const footLine = t => new Paragraph({ alignment: AlignmentType.CENTER, spacing: { line: 240, before: 0, after: 0 }, children: runs(t, { bold: true }) });
const localAno = () => new Footer({ children: [footLine('PARNAMIRIM'), footLine('2026')] });

const capa = [
  C('INSTITUTO FEDERAL DE EDUCAÇÃO, CIÊNCIA E TECNOLOGIA DO RIO GRANDE DO NORTE'),
  C('CAMPUS PARNAMIRIM'),
  C('CURSO DE INFORMÁTICA'),
  ...AUTORES.map((a, i) => C(a, { before: i === 0 ? 2200 : 0 })),
  C(TITULO, { before: 2600 }),
];

const rosto = [
  ...AUTORES.map(a => C(a)),
  C(TITULO, { before: 2600 }),
  new Paragraph({ alignment: AlignmentType.CENTER, spacing: { line: 276, before: 1200, after: 0 }, children: runs('Relatório Técnico de Desenvolvimento de Software apresentado à disciplina Programação para Internet, como Projeto Integrador do Curso de Informática do Instituto Federal de Educação, Ciência e Tecnologia do Rio Grande do Norte, Campus Parnamirim, como requisito parcial para aprovação.') }),
  new Paragraph({ alignment: AlignmentType.CENTER, spacing: { line: 276, before: 360, after: 0 }, children: runs('Orientadores: Prof. Daniel Aguiar e Prof. Marcelo Damasceno.') }),
];

const resumoTxt = 'Muitas barbearias, salões e clínicas ainda controlam a agenda em caderno, planilha ou pelo WhatsApp. Isso causa horários marcados em duplicidade, obriga alguém a ficar respondendo clientes para marcar e não evita que o cliente esqueça o horário e falte. Este relatório descreve o desenvolvimento do Agennix, um sistema *web* de agendamento no modelo SaaS em que vários estabelecimentos usam a mesma aplicação, cada um vendo apenas os próprios dados (arquitetura *multi-tenant*). O sistema tem um painel com três perfis de acesso (administrador, atendente e profissional), cadastro de serviços e de profissionais com expediente semanal, agenda nas visões de dia, semana e mês, uma página pública onde o cliente marca o horário sem criar conta e o envio automático de confirmação e lembrete por SMS. O *frontend* foi feito em Next.js, React, TypeScript e Tailwind CSS, e o *backend* em Python com Flask e SQLAlchemy, com PostgreSQL 16 como banco de dados, APScheduler e Twilio para os SMS e Docker Compose para executar o conjunto. O trabalho foi dividido em entregas curtas guiadas por histórias de usuário, cada uma desenvolvida em uma *branch* e integrada por *pull request* no GitHub. Ao final, oito das doze histórias planejadas foram concluídas e uma ficou parcial. O *backend* tem 84 testes automatizados, todos passando, e o próprio banco de dados impede que um profissional tenha dois agendamentos no mesmo horário.';

const preTit = t => new Paragraph({ alignment: AlignmentType.CENTER, spacing: { line: 360, before: 0, after: 360 }, children: [new TextRun({ text: t, bold: true })] });
const resumo = [
  preTit('RESUMO'),
  new Paragraph({ alignment: AlignmentType.JUSTIFIED, spacing: { line: 360 }, children: runs(resumoTxt) }),
  new Paragraph({ alignment: AlignmentType.JUSTIFIED, spacing: { line: 360, before: 360 }, children: runs('**Palavras-chave:** agendamento *online*; *multi-tenant*; Flask; Next.js; SMS.') }),
  new Paragraph({ pageBreakBefore: true, alignment: AlignmentType.CENTER, spacing: { line: 360, after: 360 }, children: [new TextRun({ text: 'SUMÁRIO', bold: true })] }),
  new TableOfContents('Sumário', { hyperlink: true, headingStyleRange: '1-3' }),
];

/* =====================================================================
   1 INTRODUCAO
   ===================================================================== */
H1('1 INTRODUÇÃO');
H2('1.1 CONTEXTUALIZAÇÃO E PROBLEMA');
P('Barbearias, salões de beleza, clínicas e estúdios trabalham com hora marcada: cada atendimento ocupa um profissional por um certo tempo. Nos estabelecimentos menores, a agenda geralmente fica num caderno, numa planilha ou nas conversas do WhatsApp, e para marcar um horário o cliente depende de alguém disponível para responder.');
P('Na prática, isso gera alguns problemas. Dois atendentes podem marcar o mesmo profissional no mesmo horário sem perceber. Fora do expediente ninguém responde, e o cliente que queria marcar à noite ou no domingo acaba desistindo. Também há as faltas: o cliente esquece o compromisso e o profissional fica parado num horário que poderia ter sido de outra pessoa.');
P('O Agennix foi pensado para resolver esses problemas. Ele é um sistema *web* oferecido como serviço (SaaS, *Software as a Service*), no qual vários estabelecimentos usam a mesma aplicação sem que um veja os dados do outro. Como profissional, serviço e agendamento existem em qualquer negócio desse tipo, o sistema não foi feito só para barbearias: o ramo do estabelecimento é apenas um campo do seu cadastro.');

H2('1.2 OBJETIVOS');
H3('1.2.1 Objetivo geral');
P('Desenvolver um sistema *web* de agendamento para estabelecimentos que trabalham com hora marcada, capaz de atender vários estabelecimentos ao mesmo tempo, organizar a agenda da equipe, permitir que o cliente marque horário sem criar conta e diminuir as faltas com lembretes automáticos por SMS.');
H3('1.2.2 Objetivos específicos');
P('Os objetivos específicos do projeto são:');
ALINEAS([
  'a)\timplementar o login dos usuários do painel e o controle de acesso por perfil (administrador, atendente e profissional);',
  'b)\timplementar o cadastro de serviços, com duração e preço, e de profissionais, com o expediente semanal de cada um;',
  'c)\timplementar a agenda do painel, com criação, edição, conclusão, registro de falta e cancelamento de agendamentos, nas visões de dia, semana e mês e com filtros por profissional e por serviço;',
  'd)\timpedir que um mesmo profissional tenha dois agendamentos no mesmo horário, com essa regra garantida pelo banco de dados;',
  'e)\toferecer um *link* público de agendamento para cada estabelecimento, no qual o cliente informa apenas nome e celular;',
  'f)\tenviar automaticamente uma confirmação por SMS no agendamento público e um lembrete por SMS antes de cada atendimento;',
  'g)\tmanter os dados de cada estabelecimento isolados, em uma arquitetura *multi-tenant*;',
  'h)\tmodelar o banco de dados completo do produto, incluindo os módulos financeiro, de pacotes e de assinatura, que ficaram para as próximas entregas.',
]);

H2('1.3 JUSTIFICATIVA');
P('A agenda é o centro de um negócio de hora marcada. Um horário vazio é dinheiro perdido, e um horário marcado duas vezes deixa um cliente insatisfeito. Reunir a agenda da equipe em um só lugar, acessível ao cliente a qualquer hora, diminui o trabalho de confirmar horários por telefone ou mensagem e acaba com o erro mais caro, que é o agendamento sobreposto.');
P('O lembrete automático serve para reduzir as faltas, que são o prejuízo mais difícil de recuperar, porque quando o cliente não aparece já não dá tempo de oferecer o horário a outra pessoa. A equipe escolheu o SMS porque ele chega em qualquer celular, sem precisar de aplicativo, e porque existem provedores com API oficial, como o Twilio. A ideia inicial era usar o WhatsApp por meio da Evolution API, que não é oficial. Essa opção foi abandonada porque integrações não oficiais podem levar a Meta a banir o número, o que deixaria todos os estabelecimentos sem lembretes de uma vez.');
P('Para a equipe, o projeto também foi uma oportunidade de juntar em uma mesma aplicação vários conteúdos vistos no curso: banco de dados relacional, API REST, autenticação, tarefas em segundo plano, integração com serviço externo, testes automatizados e Docker.');

H2('1.4 ORGANIZAÇÃO DO DOCUMENTO');
P('O restante do documento está organizado da seguinte forma: a seção 2 apresenta os conceitos e as tecnologias usados; a seção 3 descreve como o trabalho foi conduzido e quais ferramentas foram utilizadas; a seção 4 traz a modelagem (histórias de usuário, diagramas e banco de dados); a seção 5 mostra o sistema funcionando, os testes e o repositório; e a seção 6 apresenta as considerações finais. A formatação segue as normas da ABNT para trabalhos acadêmicos e relatórios técnicos (ASSOCIAÇÃO BRASILEIRA DE NORMAS TÉCNICAS, 2011, 2015, 2018, 2021).');

/* =====================================================================
   2 REFERENCIAL TEORICO
   ===================================================================== */
H1('2 REFERENCIAL TEÓRICO');
H2('2.1 APLICAÇÕES WEB E O ESTILO ARQUITETURAL REST');
P('Uma aplicação *web* funciona no modelo cliente-servidor: o navegador faz requisições HTTP a um servidor e mostra as respostas ao usuário. Fielding (2000) definiu o estilo arquitetural REST (*Representational State Transfer*), em que o servidor expõe recursos identificados por URIs e manipulados pelos métodos do HTTP, como GET, POST, PATCH e DELETE, sem guardar estado entre uma requisição e outra.');
P('No Agennix, o *backend* é uma API REST que recebe e devolve dados em JSON e usa os códigos de status do HTTP para indicar o resultado: 201 quando um registro é criado, 400 para dados inválidos, 401 quando o usuário não está logado, 403 quando o perfil não tem permissão, 404 quando o registro não existe e 409 quando o horário já está ocupado. Com o *frontend* separado do *backend*, cada parte pode mudar sem afetar a outra, e a mesma API pode atender outras integrações no futuro.');

H2('2.2 FRONTEND: REACT, NEXT.JS, TYPESCRIPT E TAILWIND CSS');
P('O React é uma biblioteca JavaScript para montar interfaces a partir de componentes. Quando os dados mudam, ele atualiza apenas a parte da tela que foi afetada (META, 2026). O Next.js é um *framework* construído sobre o React que adiciona roteamento por arquivos, renderização no servidor e otimizações de compilação (VERCEL, 2026). O projeto usa o App Router do Next.js com grupos de rotas (*route groups*), que são pastas entre parênteses usadas para separar as áreas do site (página de apresentação, agendamento público, login e painel) sem mudar as URLs. Assim, cada área pode ter o seu próprio *layout*.');
P('O TypeScript adiciona tipos ao JavaScript, o que ajuda a encontrar erros ainda durante a escrita do código, como tentar ler um campo que não existe na resposta da API (MICROSOFT, 2026). O Tailwind CSS é um *framework* de estilos baseado em classes utilitárias aplicadas direto nos elementos, o que evita arquivos CSS extensos e ajuda a manter a aparência consistente (TAILWIND LABS, 2026).');

H2('2.3 BACKEND: PYTHON E FLASK');
P('O Flask é um *microframework* *web* para Python. Ele traz o básico (rotas, requisições, respostas e configuração) e deixa o restante para extensões (PALLETS, 2026). No Agennix foram usadas as seguintes: Flask-RESTful, que organiza a API em classes com um método para cada verbo HTTP (FLASK-RESTFUL, 2026); Flask-Login, que cuida da sessão do usuário logado por meio de *cookie* (FLASK-LOGIN, 2026); Flask-SQLAlchemy, que integra o SQLAlchemy à aplicação; e Flask-Migrate, que usa o Alembic para versionar a estrutura do banco em migrações.');
P('O SQLAlchemy é uma biblioteca de mapeamento objeto-relacional (ORM, *Object-Relational Mapping*): cada tabela é representada por uma classe e cada linha por um objeto, então boa parte do acesso ao banco é feita em Python, sem escrever SQL à mão (SQLALCHEMY, 2026). O código do *backend* foi dividido em camadas: recursos (a API), esquemas (validação dos dados), serviços (regras de negócio) e modelos (acesso ao banco). Essa divisão segue o padrão *Service Layer* descrito por Fowler (2002), em que as regras de negócio ficam em uma camada própria e não se misturam com o código das rotas.');

H2('2.4 BANCO DE DADOS RELACIONAL: POSTGRESQL');
P('Um sistema gerenciador de banco de dados (SGBD) relacional guarda os dados em tabelas ligadas por chaves primárias e estrangeiras e garante as propriedades ACID (atomicidade, consistência, isolamento e durabilidade) nas transações (ELMASRI; NAVATHE, 2018). O PostgreSQL é um SGBD relacional de código aberto que, além das restrições comuns ({{NOT NULL}}, {{UNIQUE}}, {{CHECK}} e {{FOREIGN KEY}}), possui as restrições de exclusão ({{EXCLUDE}}), que impedem que duas linhas atendam ao mesmo tempo a uma condição de comparação (THE POSTGRESQL GLOBAL DEVELOPMENT GROUP, 2026).');
P('Esse recurso pesou na escolha do banco. Usando um índice GiST, a extensão {{btree_gist}} e o tipo de intervalo {{tstzrange}}, o próprio banco recusa dois agendamentos ativos do mesmo profissional com horários que se sobrepõem. A aplicação também confere o conflito antes de salvar, para mostrar uma mensagem clara ao usuário, mas quem garante a regra é o banco. Isso cobre o caso de duas pessoas tentando marcar o mesmo horário quase no mesmo instante, que a verificação feita só na aplicação não pegaria.');

H2('2.5 ARQUITETURA MULTI-TENANT');
P('Em uma aplicação SaaS *multi-tenant*, uma única instância do sistema atende vários clientes (*tenants*), e os dados de cada um ficam separados dos demais. Chong, Carraro e Wolter (2006) descrevem três formas de fazer essa separação: um banco de dados para cada cliente, um esquema para cada cliente dentro do mesmo banco, ou todas as tabelas compartilhadas com uma coluna que identifica o cliente. A terceira é a mais barata de manter, porque as migrações rodam uma vez só e cadastrar um cliente novo é apenas inserir uma linha. Em troca, toda consulta precisa filtrar por essa coluna.');
P('O Agennix usa a terceira forma. Cada estabelecimento é uma linha da tabela {{tenants}}, e todas as tabelas de negócio têm a coluna {{tenant_id}}. Para não depender de lembrar o filtro em cada consulta, o acesso aos dados passa por duas funções centrais, {{scoped}} e {{get_owned}}. Se alguém tentar acessar um registro de outro estabelecimento, a API responde como se ele não existisse (404).');

H2('2.6 CONTROLE DE ACESSO BASEADO EM PAPÉIS');
P('No controle de acesso baseado em papéis (RBAC, *Role-Based Access Control*), as permissões ficam associadas a papéis, e cada usuário recebe um papel em vez de uma lista de permissões individual, o que facilita a administração (SANDHU *et al.*, 1996). O Agennix tem três papéis no painel: administrador, atendente e profissional. No *backend*, eles são verificados por um decorador criado no projeto, o {{roles_required}}. No *frontend*, cada perfil vê apenas os itens de menu que pode usar, mas isso é só visual: quem bloqueia de fato o acesso é o servidor.');

H2('2.7 TAREFAS AGENDADAS E ENVIO DE SMS');
P('Algumas funções do sistema não dependem de uma ação do usuário, e sim do relógio, como mandar um lembrete duas horas antes do atendimento. Para isso foi usado o APScheduler, uma biblioteca Python que executa funções em intervalos definidos (APSCHEDULER, 2026). Ele roda em um processo separado do servidor *web* e, a cada minuto, cria os lembretes dos agendamentos que estão se aproximando e envia as mensagens pendentes.');
P('Os SMS são enviados pela API REST do Twilio, uma plataforma de comunicação que fornece números de envio e entrega as mensagens às operadoras (TWILIO, 2026). Cada mensagem é registrada na tabela {{notifications}} com a situação (pendente, enviada ou falhou), o número de tentativas e o erro, quando há. Com isso, o sistema consegue tentar de novo quando o envio falha, e a equipe consegue saber exatamente o que foi enviado.');

H2('2.8 CONTEINERIZAÇÃO COM DOCKER');
P('Um contêiner empacota a aplicação junto com as suas dependências e roda do mesmo jeito em qualquer máquina que tenha o Docker instalado (MERKEL, 2014). Isso evita o problema de o sistema funcionar no computador de um integrante e não no de outro. O Docker Compose descreve, em um único arquivo, todos os serviços do sistema e como eles se conectam (DOCKER INC., 2026). O Agennix usa quatro serviços: o banco PostgreSQL, o *backend* Flask, o processo que envia os SMS e o *frontend* Next.js.');

H2('2.9 ENGENHARIA DE SOFTWARE APLICADA AO PROJETO');
P('Os métodos ágeis dão prioridade a entregar *software* funcionando com frequência e a se adaptar a mudanças, em vez de seguir um plano fechado (BECK *et al.*, 2001). O Kanban organiza o trabalho como um fluxo contínuo de tarefas visíveis em um quadro (ANDERSON, 2010), e o Scrum divide o trabalho em ciclos de duração fixa chamados *sprints* (SCHWABER; SUTHERLAND, 2020). Sommerville (2019) e Pressman e Maxim (2021) descrevem o desenvolvimento incremental, em que o sistema cresce em versões, cada uma com novas funcionalidades já testadas.');
P('Os requisitos foram escritos como histórias de usuário, no formato "Como [papel], eu quero [funcionalidade] para que [benefício]", cada uma com critérios de aceitação que dizem quando ela está pronta (COHN, 2004). Na modelagem foram usados os diagramas de casos de uso e de classes da UML (*Unified Modeling Language*) (BOOCH; RUMBAUGH; JACOBSON, 2006) e o modelo entidade-relacionamento para o banco de dados (ELMASRI; NAVATHE, 2018). Os testes automatizados conferem as regras de negócio a cada mudança no código e também servem como documentação do comportamento esperado (MARTIN, 2009).');

/* =====================================================================
   3 METODOLOGIA
   ===================================================================== */
H1('3 METODOLOGIA E PROCESSO DE DESENVOLVIMENTO');
H2('3.1 METODOLOGIA DE TRABALHO');
P('O desenvolvimento foi iterativo e incremental, com inspiração no Kanban. O ponto de partida foi um *backlog* de doze histórias de usuário, numeradas de 5.1 a 5.12, cada uma com os seus critérios de aceitação (seção 4.1). Não foram usadas *sprints* de duração fixa. Em vez disso, o trabalho foi dividido em entregas: cada entrega juntava algumas histórias relacionadas, era desenvolvida em uma *branch* própria no Git e entrava na *branch* principal ({{main}}) por um *pull request* no GitHub, em um fluxo parecido com o GitHub *flow* (GITHUB, 2026). Dessa forma, a {{main}} sempre tinha uma versão do sistema funcionando.');
P('Antes de escrever a primeira regra de negócio, a equipe desenhou o modelo de dados completo, com as dezenove tabelas do produto, e o documentou no arquivo {{docs/modelagem.md}}, junto com uma tabela que liga cada critério de aceitação à tabela ou à coluna que o atende. Para os lembretes por SMS, que envolviam mais decisões de arquitetura, também foram escritos uma especificação e um plano de implementação antes do código. Cada funcionalidade foi entregue com testes automatizados rodando contra um PostgreSQL de verdade, já que recursos como a restrição de exclusão não existem no SQLite.');
P('As tarefas foram divididas de acordo com a afinidade de cada integrante. Vinícius Miranda coordenou o projeto e ficou com a maior parte do desenvolvimento: definiu a arquitetura e implementou o *backend* em Flask, o banco de dados, o *frontend* em Next.js, a integração com o Twilio e os testes automatizados. Ele também manteve o repositório e integrou os *pull requests*, por isso os *commits* aparecem no nome dele. Gabriela de Lima participou do levantamento de requisitos, ajudou a escrever as histórias de usuário e os critérios de aceitação e testou manualmente as telas do painel e do agendamento público. João Gabriel ajudou na modelagem, revisando o modelo entidade-relacionamento e os diagramas de casos de uso e de classes, e conferiu as regras de negócio com os critérios de aceitação. Irma Karoline cuidou da documentação, organizando este relatório nas normas da ABNT, fazendo as capturas de tela e revisando o texto. As tarefas eram combinadas no grupo de mensagens da equipe, e o andamento era apresentado aos orientadores durante as aulas da disciplina.');
P('As mensagens de *commit* indicam a camada alterada ({{backend:}}, {{frontend:}}, {{docs:}}) e a história atendida, então é possível ver no histórico do repositório quando cada requisito foi implementado. O Quadro 1 resume as entregas.');
QUADRO('Iterações do desenvolvimento', [1900, 1500, 4172, 1500], ['Iteração', 'Período', 'Entregas', 'Histórias'], [
  ['0 – Fundação', '14/09 a 06/10/2026', 'Repositório e dependências; estrutura do *backend* em camadas; projeto Next.js com grupos de rotas; Docker Compose; README; modelagem do banco com diagrama ER, dicionário de dados e matriz de rastreabilidade.', '—'],
  ['1 – Agendamentos (*pull request* nº 1)', '06/10 a 18/10/2026', 'Fábrica da aplicação, modelos do núcleo, migração inicial e dados de demonstração; login e sessão; cadastro de serviços e profissionais; agenda do painel; agendamento público sem login.', '5.1, 5.2, 5.4, 5.8, 5.9, 5.12'],
  ['2 – Perfis de acesso (*pull request* nº 2)', '18/11 a 23/11/2026', 'Decorador de perfis no *backend*; cadastro de usuários pelo administrador; menu e agenda por perfil no *frontend*.', '5.5'],
  ['3 – Lembretes por SMS (*pull request* nº 3)', '23/11/2026', 'Troca do canal de WhatsApp para SMS; tabela de notificações; integração com o Twilio; confirmação no agendamento público; processo agendador; refazer o lembrete na remarcação.', '5.3, 5.12'],
], 'Autoria própria (2026), com base no histórico de *commits* do repositório.');

H2('3.2 FERRAMENTAS E TECNOLOGIAS');
P('O Quadro 2 lista as linguagens, os *frameworks*, as bibliotecas e as ferramentas usadas, com as versões que constam nos arquivos de dependências do projeto. O sistema ainda não está publicado em nenhum servidor: ele roda localmente com o Docker Compose, que sobe os quatro contêineres com um único comando.');
QUADRO('Ferramentas e tecnologias utilizadas', [1800, 3000, 4272], ['Camada', 'Tecnologia (versão)', 'Finalidade no projeto'], [
  ['*Frontend*', 'Next.js 16.4 e React 19.3', 'Interface do painel e da página pública de agendamento'],
  ['*Frontend*', 'TypeScript 5', 'Tipagem estática do código do *frontend*'],
  ['*Frontend*', 'Tailwind CSS 4', 'Estilização por classes utilitárias'],
  ['*Backend*', 'Python 3.12', 'Linguagem do *backend*'],
  ['*Backend*', 'Flask 3.1 e Flask-RESTful 0.3', 'Servidor *web* e API REST'],
  ['*Backend*', 'Flask-Login 0.6', 'Sessão do usuário autenticado'],
  ['*Backend*', 'SQLAlchemy 2.0 e Flask-SQLAlchemy 3.1', 'Mapeamento objeto-relacional'],
  ['*Backend*', 'Flask-Migrate 4.1 (Alembic 1.20)', 'Migrações do banco de dados'],
  ['*Backend*', 'phonenumbers e email-validator', 'Validação de celular (formato E.164) e de e-mail'],
  ['*Backend*', 'APScheduler 3.11', 'Execução periódica do envio de SMS'],
  ['*Backend*', 'requests 2.34', 'Chamadas à API REST do Twilio'],
  ['*Backend*', 'Gunicorn 26', 'Servidor WSGI para execução em produção'],
  ['Banco de dados', 'PostgreSQL 16 (driver psycopg2 2.9)', 'SGBD relacional'],
  ['API externa', 'Twilio Programmable Messaging', 'Envio de SMS'],
  ['Testes', 'pytest e pytest-flask; executor de testes do Node.js', 'Testes automatizados do *backend* e do *frontend*'],
  ['Qualidade', 'ESLint 9', 'Análise estática do código do *frontend*'],
  ['Infraestrutura', 'Docker e Docker Compose; Node.js 22', 'Conteinerização e ambiente de execução'],
  ['Versionamento', 'Git e GitHub', 'Controle de versão, *pull requests* e hospedagem do código'],
  ['Desenvolvimento', 'Visual Studio Code', 'Ambiente de desenvolvimento integrado (IDE)'],
  ['Modelagem', 'Mermaid e SVG', 'Elaboração dos diagramas deste relatório'],
], 'Autoria própria (2026), com base em {{requirements.txt}}, {{package.json}} e nos {{Dockerfile}} do projeto.');

/* =====================================================================
   4 MODELAGEM
   ===================================================================== */
H1('4 MODELAGEM E ARTEFATOS DE SOFTWARE');
H2('4.1 REQUISITOS DO SISTEMA E HISTÓRIAS DE USUÁRIO');
P('Os requisitos funcionais foram escritos como doze histórias de usuário, que aparecem no Quadro 3 com os critérios de aceitação (CA) e a situação de cada uma no fim do período coberto por este relatório. Os papéis usados nas histórias são os três perfis do painel (administrador, atendente e profissional), o cliente final, o dono do estabelecimento, o provedor da plataforma e o integrador de sistemas.');

const US = [
  ['5.1', 'Tela de login com autenticação', 'Como usuário do painel (administrador, atendente ou profissional), eu quero entrar com e-mail e senha para que somente pessoas autorizadas acessem a agenda do estabelecimento.',
    ['Validar as credenciais e exibir mensagem de erro quando forem inválidas.', 'Manter a sessão ativa durante a navegação.', 'Encerrar a sessão com segurança ao sair (*logout*).'], 'Implementada.'],
  ['5.2', 'Cadastro e manutenção de agendamentos', 'Como atendente, eu quero criar, consultar, alterar e cancelar agendamentos para que a agenda reflita sempre a situação real do estabelecimento.',
    ['Exigir cliente, profissional, data, horário e serviço.', 'Salvar as alterações imediatamente.', 'Não excluir nem alterar um agendamento passado sem confirmação.'], 'Implementada. O cancelamento só muda a situação para "cancelado", sem apagar o registro, e remarcar ou cancelar um agendamento passado pede confirmação.'],
  ['5.3', 'Lembretes automáticos por SMS', 'Como dono do estabelecimento, eu quero que o cliente receba um lembrete automático por SMS antes do horário para que diminuam as faltas.',
    ['A mensagem deve conter nome do cliente, serviço, profissional, dia e horário.', 'O envio deve ocorrer com antecedência pré-definida.', 'Validar o formato do número de celular.'], 'Implementada (canal alterado de WhatsApp para SMS). O envio real depende de uma conta paga do Twilio.'],
  ['5.4', 'Painel de agendamentos', 'Como atendente, eu quero visualizar os agendamentos em visões diária, semanal e mensal, com filtros, para que eu organize o dia de trabalho com rapidez.',
    ['Filtrar por profissional ou por serviço.', 'Exibir a situação de cada agendamento de forma visual.', 'Alternar entre as visões diária, semanal e mensal.'], 'Implementada na tela de agendamentos.'],
  ['5.5', 'Sistema de permissões (RBAC)', 'Como administrador, eu quero definir o perfil de acesso de cada usuário para que cada pessoa veja apenas o que lhe compete.',
    ['O profissional vê apenas os próprios atendimentos e clientes.', 'O atendente gerencia a agenda, mas não vê dados financeiros.', 'Configurações e faturamento ficam restritos ao administrador.'], 'Implementada.'],
  ['5.6', 'Painel financeiro', 'Como administrador, eu quero acompanhar a receita bruta, os custos e o crescimento do estabelecimento para que eu tome decisões com base em números.',
    ['Filtros de período, do diário ao anual.', 'Faturamento por tipo de serviço e por profissional.', 'Valores em formato monetário, com somatório.'], 'Não iniciada; modelada (tabelas PAYMENTS e EXPENSES).'],
  ['5.7', 'Criação de *endpoints* (API REST)', 'Como integrador de sistemas, eu quero uma API REST para que eu possa integrar o Agennix a outras ferramentas.',
    ['Responder em JSON com códigos de status HTTP padronizados.', 'Exigir um *token* válido em toda requisição.', 'Rejeitar requisições com campos obrigatórios ausentes.'], 'Parcial: CA1 e CA3 atendidos; a autenticação por chave de API para integradores ainda não foi implementada.'],
  ['5.8', 'Agendamento pelo atendente', 'Como atendente, eu quero registrar um agendamento em poucos passos, cadastrando o cliente na hora se necessário, para que o atendimento por telefone ou no balcão seja ágil.',
    ['Impedir o agendamento se o profissional já estiver ocupado.', 'Permitir cadastrar um cliente novo durante o agendamento.', 'Calcular o horário de término pela duração do serviço.'], 'Implementada.'],
  ['5.9', 'Modelagem *multi-tenant*', 'Como provedor da plataforma, eu quero que cada estabelecimento tenha os seus dados isolados para que vários clientes usem o mesmo sistema com segurança.',
    ['Toda consulta e todo registro devem estar vinculados ao estabelecimento.', 'Um usuário jamais vê ou edita dados de outra unidade.', 'O cadastro de um cliente novo não sobrescreve nem mistura dados de outra loja.'], 'Implementada.'],
  ['5.10', '*Landing page* de apresentação e vendas', 'Como visitante, eu quero conhecer a proposta, os recursos e os planos do Agennix para que eu decida contratar o serviço.',
    ['Apresentar proposta de valor, recursos e depoimentos.', 'Exibir tabela comparativa de planos com chamada para ação.', 'Ter *layout* responsivo e carregamento rápido.', 'Oferecer canal ou formulário de contato.'], 'Não iniciada; rotas criadas no *frontend*.'],
  ['5.11', 'Assinatura e planos recorrentes (SaaS)', 'Como dono do estabelecimento, eu quero assinar um plano com cobrança recorrente para que eu use o sistema sem interrupções.',
    ['Processar o pagamento recorrente e confirmar a transação.', 'Liberar o acesso quando a cobrança for confirmada.', 'Em caso de falha no pagamento, alertar e aplicar tolerância antes de suspender.', 'Permitir mudar de plano ou cancelar a renovação.'], 'Não iniciada; modelada (tabelas PLANS e SUBSCRIPTIONS).'],
  ['5.12', 'Agendamento rápido pelo cliente, sem login', 'Como cliente final, eu quero agendar pelo *link* do estabelecimento informando apenas nome e celular para que eu marque um horário sem precisar criar conta.',
    ['Não exigir senha; pedir apenas nome e telefone.', 'Validar o número de celular.', 'Enviar confirmação automática por SMS.', 'Não permitir a escolha de horários ocupados.'], 'Implementada.'],
];
nQuadro++;
body.push(caption(`Quadro ${nQuadro} – Histórias de usuário e critérios de aceitação`));
US.forEach(([id, titulo, historia, cas, sit], i) => {
  const rows = [
    new TableRow({ cantSplit: true, children: [cell(`História ${id} – ${titulo}`, TW, { span: 2, bold: true, shade: true, keep: true })] }),
    new TableRow({ cantSplit: true, children: [cell('História', 1900, { bold: true, keep: true }), cell(historia, TW - 1900, { keep: true })] }),
    new TableRow({ cantSplit: true, children: [cell('Critérios de aceitação', 1900, { bold: true, keep: true }), cell(cas.map((c, k) => `CA${k + 1} – ${c}`), TW - 1900, { keep: true })] }),
    new TableRow({ cantSplit: true, children: [cell('Situação', 1900, { bold: true }), cell(sit, TW - 1900)] }),
  ];
  body.push(new Table({ width: { size: TW, type: WidthType.DXA }, columnWidths: [1900, TW - 1900], rows }));
  if (i < US.length - 1) body.push(new Paragraph({ spacing: { line: 240, before: 0, after: 0 }, children: [new TextRun({ text: '', size: 12 })] }));
});
body.push(fonte('Fonte: Autoria própria (2026).'));

P('Além dos requisitos funcionais, foram definidos os requisitos não funcionais do Quadro 4.');
QUADRO('Requisitos não funcionais', [1000, 2000, 6072], ['Código', 'Requisito', 'Descrição'], [
  ['RNF01', 'Isolamento', 'Os dados de um estabelecimento nunca podem ser lidos ou alterados por usuários de outro.'],
  ['RNF02', 'Integridade da agenda', 'O banco de dados deve recusar agendamentos sobrepostos do mesmo profissional, mesmo com requisições simultâneas.'],
  ['RNF03', 'Segurança das credenciais', 'As senhas são guardadas apenas como *hash* (biblioteca Werkzeug), nunca em texto puro.'],
  ['RNF04', 'Fuso horário', 'Os horários são calculados no fuso do estabelecimento (padrão America/Sao_Paulo) e gravados com fuso ({{timestamptz}}).'],
  ['RNF05', 'Valores monetários', 'Valores guardados como {{NUMERIC(10,2)}}, nunca em ponto flutuante; o preço do agendamento é copiado do serviço no momento da criação.'],
  ['RNF06', 'Confiabilidade do SMS', 'Nenhuma mensagem pode ser enviada duas vezes; o texto sai sem acentos para caber em 160 caracteres por segmento; uma falha do provedor não pode impedir nem atrasar a criação do agendamento.'],
  ['RNF07', 'Portabilidade', 'Todo o ambiente deve subir com um único comando ({{docker compose up}}).'],
  ['RNF08', 'Testabilidade', 'As regras de negócio devem ser cobertas por testes automatizados executados contra o PostgreSQL.'],
]);

H2('4.2 DIAGRAMA DE CASOS DE USO');
P('A Figura 1 mostra o diagrama de casos de uso, com os atores e as funcionalidades que cada um usa.');
P('O diagrama tem seis atores. Quatro deles são pessoas e correspondem aos perfis do sistema. O **Atendente** faz login e gerencia a agenda, mas não mexe nos cadastros de profissionais, serviços e usuários. O **Administrador** pode fazer tudo o que o atendente faz e ainda mantém esses cadastros; por isso foi usada uma generalização entre os dois atores (a seta com triângulo), que evita repetir as mesmas associações. O **Profissional** só faz login e consulta a própria agenda, sem poder alterá-la. O **Cliente final** não tem login e usa apenas o *link* público de agendamento (UC08). Os outros dois atores não são pessoas: o **Agendador** é um ator temporal, o processo que roda a cada minuto e dispara os lembretes (UC10), e o **Twilio** é o sistema externo que entrega as mensagens.');
FIG('Diagrama de casos de uso do Agennix', 'diag/casos-de-uso.png', { maxHcm: 12.5 });
P('O UC03 (Gerenciar agendamentos) reúne criar, editar ou remarcar, concluir, registrar falta e cancelar. Ele é estendido pelo UC04 (Cadastrar cliente no agendamento), que só acontece quando o cliente ainda não está cadastrado, por isso a relação é «extend». Já o UC08 (Agendar pelo *link* público) sempre gera uma confirmação, então inclui o UC09 (Enviar confirmação por SMS) com a relação «include». Os casos de uso de manutenção (UC05, UC06 e UC07) cobrem cadastrar, consultar e alterar. Nenhum registro é apagado de fato: ele é desativado pelo campo {{active}}, para não perder o histórico de agendamentos.');

H2('4.3 DIAGRAMA DE ARQUITETURA DO SISTEMA');
P('A Figura 2 mostra a arquitetura do sistema e o caminho dos dados entre a interface, a API, o banco de dados e o serviço de SMS.');
FIG('Diagrama de arquitetura do Agennix', 'diag/arquitetura.png');
P('O sistema segue o modelo cliente-servidor em três camadas, e cada parte roda em um contêiner do Docker Compose. Na camada de apresentação, o *frontend* Next.js separa as páginas em grupos de rotas: {{(auth)}} para o login, {{(dashboard)}} para o painel e {{(booking)}} para o agendamento público. Todas as páginas falam com o *backend* pelo mesmo módulo, {{lib/api.ts}}, que envia as requisições com o *cookie* de sessão e transforma as respostas de erro em mensagens para o usuário.');
P('Na camada de aplicação, o *backend* Flask expõe a API REST no prefixo {{/api}}. Cada requisição chega a um recurso do Flask-RESTful, que confere o login e o perfil (pacote {{auth}}), valida os dados recebidos (pacote {{schemas}}) e chama a camada de serviços ({{services}}). É nos serviços que ficam as regras de negócio: calcular o horário de término, verificar conflito, calcular os horários livres e criar as notificações. Os serviços usam os modelos do SQLAlchemy ({{models}}), que gravam os dados no PostgreSQL.');
P('O envio de SMS roda separado, no serviço {{scheduler}}, que executa o comando {{flask scheduler}}. Ele não fica dentro do servidor *web* porque, no modo de desenvolvimento, o servidor reinicia sozinho a cada alteração, e em produção ele roda com vários processos. Nos dois casos haveria mais de um agendador ativo, e o mesmo SMS sairia repetido. A cada minuto, o {{scheduler}} lê os agendamentos, cria os lembretes dos que estão dentro da janela de antecedência (duas horas, por padrão) e envia as mensagens pendentes pelo Twilio, que as entrega no celular do cliente.');
P('Um exemplo do fluxo completo é o agendamento público. O cliente abre a página {{/agendar/[slug]}}, que busca no *backend* os serviços, os profissionais e os horários livres do dia escolhido. Esses horários são calculados de 30 em 30 minutos, com base no expediente do profissional, na duração do serviço e nos agendamentos que já existem. Quando o cliente confirma, o *frontend* envia nome, celular e horário. O *backend* valida o número, encontra ou cadastra o cliente, cria o agendamento com o término calculado e registra uma confirmação pendente, que o {{scheduler}} envia em até um minuto. Se outra pessoa pegar o mesmo horário nesse meio-tempo, o banco recusa a gravação e o cliente vê a mensagem "Horário indisponível" (HTTP 409).');

H2('4.4 DIAGRAMA DE CLASSES');
P('Para não ficar ilegível, o diagrama de classes foi dividido em duas partes. A Figura 3 mostra as classes de entidade, com atributos, métodos e associações, e a Figura 4 mostra a herança e a camada de serviços.');
P('As classes de entidade são os modelos SQLAlchemy da pasta {{app/models}}. As chaves estrangeiras não foram desenhadas como atributos porque já aparecem nas associações, com a multiplicidade de cada lado e a seta indicando a direção de navegação.');
P('A classe principal é **Appointment** (agendamento). Ela está ligada a exatamente um **Client**, um **Professional** e um **Service**, e pode estar ligada ao **User** que a criou. Essa última associação fica vazia quando o agendamento vem do *link* público. O atributo {{price_charged}} guarda o preço do serviço no momento do agendamento, para que um aumento de preço depois não mude o histórico, e {{ends_at}} é calculado a partir de {{duration_minutes}} do serviço. Cada agendamento pode ter no máximo duas **Notification**, uma de confirmação e uma de lembrete, e o banco garante esse limite com uma restrição de unicidade.');
FIG('Diagrama de classes: entidades e associações', 'diag/classes-entidades.png', { maxHcm: 15 });
P('**Professional** e **WorkingHours** formam uma composição (losango preenchido): o expediente não existe sem o profissional e é apagado junto com ele. Quem trabalha em dois turnos, com pausa para o almoço, tem dois registros no mesmo dia da semana. A associação entre **User** e **Professional** é 0..1 dos dois lados, porque um profissional pode existir sem ter login, e só usuários com perfil profissional são ligados a um profissional. Todas as entidades de negócio pertencem a um **Tenant** (estabelecimento).');
P('**User** herda de **UserMixin**, da biblioteca Flask-Login, que traz o que o gerenciamento de sessão precisa. Além disso, a classe tem os métodos {{set_password}} e {{check_password}}, que geram e conferem o *hash* da senha, e sobrescreve {{is_active}} para impedir o login de usuários desativados.');
FIG('Diagrama de classes: herança e camada de serviços', 'diag/classes-heranca.png');
P('Os *mixins* da Figura 4 são classes usadas só para reaproveitar atributos. **TimestampMixin** adiciona as datas de criação e de última alteração a todas as entidades, e **TenantMixin** adiciona a chave estrangeira {{tenant_id}} a todas, menos ao próprio **Tenant**. Assim, a regra de que todo dado pertence a um estabelecimento já vem da estrutura das classes e não depende de o desenvolvedor lembrar dela.');
P('Na parte de baixo estão as classes da camada de serviços. No código elas são módulos Python com funções, mas foram desenhadas como classes com os estereótipos «service» e «job» para mostrar as operações de cada uma. **AppointmentService** cria e altera agendamentos, calcula os horários livres e verifica conflitos. **ReminderTasks** tem as rotinas que o agendador roda a cada minuto. **SmsService** monta o texto das mensagens e as envia para o Twilio. As setas tracejadas são relações de dependência.');

H2('4.5 MODELAGEM DE BANCO DE DADOS');
H3('4.5.1 Modelo entidade-relacionamento');
P('A Figura 5 mostra o modelo entidade-relacionamento conceitual completo, com as dezenove entidades planejadas na fase inicial do projeto.');
P('O diagrama usa a notação pé de galinha (*crow\'s foot*): o traço duplo significa "exatamente um", o círculo significa que a participação é opcional e o pé de galinha significa "muitos". Além da agenda, o modelo já inclui o módulo financeiro (PAYMENTS e EXPENSES), os pacotes de serviços vendidos pelo estabelecimento (PACKAGES, PACKAGE_ITEMS, CLIENT_PACKAGES e CLIENT_PACKAGE_ITEMS), a assinatura da plataforma (PLANS e SUBSCRIPTIONS), as chaves de acesso para integradores (API_KEYS), as ausências dos profissionais (TIME_OFF) e quais profissionais fazem cada serviço (PROFESSIONAL_SERVICES).');
FIG('Modelo entidade-relacionamento conceitual completo (19 entidades)', 'diag/der-geral.png');
P('Todas as entidades de negócio se ligam a TENANTS, que é a base do isolamento entre estabelecimentos. A exceção é PLANS, o catálogo de planos que a plataforma vende, que é o mesmo para todos; o plano de cada estabelecimento fica em SUBSCRIPTIONS. A Figura 6 detalha as oito tabelas que já foram implementadas nesta versão.');
FIG('Diagrama entidade-relacionamento das tabelas implementadas', 'diag/der-nucleo.png');
P('O diagrama mostra os tipos de dados do PostgreSQL e as chaves primárias (PK), estrangeiras (FK) e únicas (UK). As colunas {{created_at}} e {{updated_at}} existem em todas as tabelas e foram omitidas. O e-mail em USERS é único no sistema inteiro, e não por estabelecimento, para que o login não precise pedir o estabelecimento. Já em CLIENTS o celular é único por estabelecimento ({{UNIQUE (tenant_id, whatsapp)}}), porque um mesmo cliente que frequenta duas barbearias vira dois registros independentes. A coluna se chama {{whatsapp}} porque a primeira versão do projeto usava o WhatsApp, mas hoje ela guarda o celular para onde vão os SMS.');

H3('4.5.2 Modelo lógico textual (esquema relacional)');
P('Abaixo está o esquema relacional das tabelas implementadas, no formato TABELA (atributos). A chave primária está sublinhada, e as chaves estrangeiras aparecem logo abaixo de cada tabela.');
REL('TENANTS', '__id__, name, slug, segment, email, whatsapp, address, timezone, active, created_at, updated_at');
REL('USERS', '__id__, tenant_id, name, email, password_hash, role, active, last_login_at, created_at, updated_at', ['tenant_id referencia TENANTS(id)']);
REL('CLIENTS', '__id__, tenant_id, name, whatsapp, email, password_hash, notes, created_at, updated_at', ['tenant_id referencia TENANTS(id)']);
REL('PROFESSIONALS', '__id__, tenant_id, user_id, name, nickname, phone, active, created_at, updated_at', ['tenant_id referencia TENANTS(id)', 'user_id referencia USERS(id)']);
REL('WORKING_HOURS', '__id__, tenant_id, professional_id, weekday, start_time, end_time, created_at, updated_at', ['tenant_id referencia TENANTS(id)', 'professional_id referencia PROFESSIONALS(id)']);
REL('SERVICES', '__id__, tenant_id, name, description, duration_minutes, price, active, created_at, updated_at', ['tenant_id referencia TENANTS(id)']);
REL('APPOINTMENTS', '__id__, tenant_id, client_id, professional_id, service_id, starts_at, ends_at, status, price_charged, source, notes, created_by_user_id, cancelled_at, cancellation_reason, created_at, updated_at', ['tenant_id referencia TENANTS(id)', 'client_id referencia CLIENTS(id)', 'professional_id referencia PROFESSIONALS(id)', 'service_id referencia SERVICES(id)', 'created_by_user_id referencia USERS(id)']);
REL('NOTIFICATIONS', '__id__, tenant_id, appointment_id, type, channel, destination, status, scheduled_for, sent_at, provider_message_id, error_message, attempts, created_at, updated_at', ['tenant_id referencia TENANTS(id)', 'appointment_id referencia APPOINTMENTS(id)']);
body.push(new Paragraph({ spacing: { before: 240 }, children: [] }));
P('Em seguida vêm as tabelas modeladas para as próximas entregas, que ainda não têm migração no banco. Todas também terão as colunas created_at e updated_at, omitidas aqui. A tabela APPOINTMENTS vai ganhar a coluna client_package_item_id, que referencia CLIENT_PACKAGE_ITEMS(id), para registrar o uso de pacotes.');
REL('PROFESSIONAL_SERVICES', '__professional_id__, __service_id__, tenant_id', ['professional_id referencia PROFESSIONALS(id)', 'service_id referencia SERVICES(id)', 'tenant_id referencia TENANTS(id)']);
REL('TIME_OFF', '__id__, tenant_id, professional_id, starts_at, ends_at, reason', ['tenant_id referencia TENANTS(id)', 'professional_id referencia PROFESSIONALS(id)']);
REL('PACKAGES', '__id__, tenant_id, name, description, price, validity_days, active', ['tenant_id referencia TENANTS(id)']);
REL('PACKAGE_ITEMS', '__id__, tenant_id, package_id, service_id, quantity', ['tenant_id referencia TENANTS(id)', 'package_id referencia PACKAGES(id)', 'service_id referencia SERVICES(id)']);
REL('CLIENT_PACKAGES', '__id__, tenant_id, client_id, package_id, price_paid, purchased_at, expires_at', ['tenant_id referencia TENANTS(id)', 'client_id referencia CLIENTS(id)', 'package_id referencia PACKAGES(id)']);
REL('CLIENT_PACKAGE_ITEMS', '__id__, tenant_id, client_package_id, service_id, quantity_total, remaining', ['tenant_id referencia TENANTS(id)', 'client_package_id referencia CLIENT_PACKAGES(id)', 'service_id referencia SERVICES(id)']);
REL('PAYMENTS', '__id__, tenant_id, appointment_id, client_package_id, amount, method, paid_at', ['tenant_id referencia TENANTS(id)', 'appointment_id referencia APPOINTMENTS(id)', 'client_package_id referencia CLIENT_PACKAGES(id)']);
REL('EXPENSES', '__id__, tenant_id, category, description, amount, incurred_on, recurring', ['tenant_id referencia TENANTS(id)']);
REL('PLANS', '__id__, name, slug, price_monthly, price_yearly, max_professionals, max_appointments_month, features, active, sort_order');
REL('SUBSCRIPTIONS', '__id__, tenant_id, plan_id, status, billing_cycle, gateway, gateway_customer_id, gateway_subscription_id, trial_ends_at, current_period_start, current_period_end, grace_until, cancel_at_period_end', ['tenant_id referencia TENANTS(id)', 'plan_id referencia PLANS(id)']);
REL('API_KEYS', '__id__, tenant_id, name, key_prefix, key_hash, scopes, last_used_at, expires_at, revoked_at', ['tenant_id referencia TENANTS(id)']);
body.push(new Paragraph({ spacing: { before: 240 }, children: [] }));

H3('4.5.3 Restrições de integridade');
P('Além das chaves primárias e estrangeiras, o banco tem as restrições abaixo. Elas cobrem regras que não podem ser quebradas em nenhuma situação, por isso ficam no SGBD e não apenas na aplicação:');
ALINEAS([
  'a)\t{{appointments_no_overlap}}: restrição de exclusão que impede dois agendamentos não cancelados do mesmo profissional com horários sobrepostos, definida como {{EXCLUDE USING gist (professional_id WITH =, tstzrange(starts_at, ends_at) WITH &&) WHERE (status <> \'cancelado\')}};',
  'b)\t{{notifications_unique_per_appointment}}: {{UNIQUE (appointment_id, type)}}, que impede enviar duas vezes a mesma confirmação ou o mesmo lembrete, mesmo que o agendador rode duas vezes;',
  'c)\t{{ck_clients_contact}}: {{CHECK (whatsapp IS NOT NULL OR email IS NOT NULL)}}, que garante pelo menos uma forma de contato com o cliente;',
  'd)\trestrições {{CHECK}} de domínio: perfis válidos em USERS.role; situações válidas em APPOINTMENTS.status e NOTIFICATIONS.status; origem do agendamento (painel, publico ou api); dia da semana entre 0 e 6 e fim do expediente depois do início; duração do serviço maior que zero e preço não negativo;',
  'e)\tunicidade de TENANTS.slug, que identifica o estabelecimento no *link* público, de USERS.email e do par (tenant_id, whatsapp) em CLIENTS.',
]);
P('Os campos com valores fixos foram feitos como {{VARCHAR}} com {{CHECK}}, e não com o tipo {{ENUM}} do PostgreSQL, porque incluir um valor novo em um {{ENUM}} exige alterar o tipo, o que complica as migrações.');

/* =====================================================================
   5 RESULTADOS
   ===================================================================== */
H1('5 RESULTADOS E DEMONSTRAÇÃO DO SISTEMA');
H2('5.1 TELAS DA APLICAÇÃO');
P('As telas abaixo foram capturadas com o sistema rodando localmente no Docker Compose, usando os dados de demonstração criados pelo comando {{flask seed}} (o estabelecimento "Barbearia Demo", com os profissionais Carlos e Marina e os serviços Corte, Barba e Corte + Barba) e alguns agendamentos de exemplo. Os nomes e os números de celular são fictícios. A página de apresentação (*landing page*) e o painel financeiro ainda não foram feitos, por isso não aparecem aqui.');
const SHOT = 'Autoria própria (2026), captura de tela do sistema.';
P('A Figura 7 mostra a tela de login, usada pelos três perfis do painel. Se o e-mail ou a senha estiverem errados, ou se o usuário estiver desativado, aparece uma mensagem de erro. Depois do login, a sessão fica guardada em um *cookie*, e o botão "Sair" encerra a sessão no servidor.');
FIG('Tela de login do painel', 'shots/login.png', { maxCm: 7, src: SHOT });
P('A tela de agendamentos (Figura 8) é a principal do painel. Ela mostra a agenda do dia com início e fim, cliente, serviço, profissional e celular de cada atendimento, além de um selo colorido com a situação (confirmado, concluído, cancelado ou não compareceu). Em cada linha há botões para editar ou remarcar, concluir, marcar falta e cancelar. No topo, é possível trocar entre dia, semana e mês, avançar ou voltar no calendário e filtrar por profissional ou por serviço.');
FIG('Agenda do dia, vista pelo administrador', 'shots/agenda-dia.png', { src: SHOT });
P('O botão "Novo agendamento" abre o formulário da Figura 9. O atendente procura o cliente pelo nome ou pelo celular (ou cadastra um novo ali mesmo), escolhe profissional, serviço, data e horário e pode escrever observações. O horário de término é calculado pela duração do serviço, e o sistema não deixa salvar se o profissional já estiver ocupado.');
FIG('Formulário de novo agendamento', 'shots/novo-agendamento.png', { maxCm: 9, src: SHOT });
P('A Figura 10 mostra a visão semanal, que agrupa os agendamentos por dia e ajuda a ver a ocupação da equipe ao longo da semana.');
FIG('Agenda na visão semanal', 'shots/agenda-semana.png', { maxHcm: 12, src: SHOT });
P('A Figura 11 mostra o mesmo dia da Figura 8, mas visto pelo profissional Carlos. O menu tem só a opção "Agendamentos", aparecem apenas os atendimentos dele e os botões de ação somem, já que o profissional só pode consultar a agenda. Essa regra é aplicada no *backend*: mesmo chamando a API diretamente, o profissional só recebe os próprios agendamentos.');
FIG('Agenda vista pelo perfil profissional', 'shots/agenda-profissional.png', { src: SHOT });
P('Na tela de profissionais, que só o administrador acessa, cada profissional tem nome, apelido e expediente semanal (Figura 12). Para cada dia da semana, marca-se se há atendimento e em qual horário, e é a partir disso que o sistema calcula os horários livres. Desmarcar a opção "Ativo" tira o profissional da agenda e do *link* público sem apagar o histórico dele.');
FIG('Edição de profissional e do expediente semanal', 'shots/profissional-expediente.png', { maxCm: 9, src: SHOT });
P('A tela de serviços (Figura 13) mantém o catálogo do estabelecimento, com nome, duração e preço. Em Configurações (Figura 14), o administrador cadastra os usuários do painel e escolhe o perfil de cada um. Quando o perfil é profissional, o usuário é ligado ao cadastro do profissional correspondente, e é isso que define qual agenda ele vê.');
FIG('Catálogo de serviços', 'shots/servicos.png', { src: SHOT });
FIG('Cadastro de usuários e perfis de acesso', 'shots/usuarios.png', { src: SHOT });
P('A Figura 15 mostra a página pública de agendamento, que o cliente acessa em {{/agendar/demo}}. Sem criar conta, ele escolhe o serviço, o profissional, o dia e um horário livre, e informa nome e celular. Ao confirmar, o sistema valida o número, grava o agendamento com origem "público" e programa o SMS de confirmação.');
FIG('Página pública de agendamento pelo cliente final', 'shots/publico.png', { maxHcm: 15, src: SHOT });

H2('5.2 TESTES AUTOMATIZADOS');
P('O *backend* tem 84 testes automatizados escritos com pytest e pytest-flask (PYTEST, 2026). Eles rodam em um banco PostgreSQL de teste, para que as restrições do banco também sejam testadas. O envio de SMS é trocado por uma versão falsa, então os testes não precisam de internet. O Quadro 5 mostra como os testes estão distribuídos.');
QUADRO('Testes automatizados do *backend*', [2300, 5772, 1000], ['Arquivo', 'O que verifica', 'Testes'], [
  ['{{test_auth.py}}', 'Login, credenciais inválidas, usuário desativado, sessão e *logout*', '7'],
  ['{{test_catalog.py}}', 'Cadastro de serviços e profissionais, expediente padrão e validações, busca de clientes, isolamento entre estabelecimentos', '9'],
  ['{{test_appointments.py}}', 'Criação com cálculo do término e cópia do preço, cadastro do cliente na hora, conflito de horário (inclusive com a verificação apenas no banco), confirmação para alterar agendamentos passados, filtros', '15'],
  ['{{test_public_booking.py}}', 'Horários livres de 30 em 30 minutos, respeito ao expediente e à duração, agendamento sem login, validação do celular, horário ocupado', '16'],
  ['{{test_rbac.py}}', 'Permissões do administrador, do atendente e do profissional, cadastro de usuários e regras de vínculo com profissional', '12'],
  ['{{test_notifications.py}}', 'Texto do SMS, integração com o Twilio, confirmação, janela do lembrete, não duplicidade, novas tentativas após falha, remarcação', '25'],
  ['**Total**', '', '**84**'],
]);
P('Na execução de 24 de novembro de 2026, os 84 testes do *backend* passaram, em cerca de 100 segundos. O *frontend* tem 3 testes das funções de datas, rodados com o executor de testes do próprio Node.js, que também passaram. Um dos testes do *backend* desliga a verificação de conflito feita em Python e confere que o banco, sozinho, ainda recusa o agendamento sobreposto. É esse teste que comprova a decisão de deixar a regra no banco.');

H2('5.3 REPOSITÓRIO DO CÓDIGO-FONTE');
P('O código-fonte está no repositório público do GitHub, em https://github.com/viniMirandaCpro/agennix (MIRANDA, 2026). O README.md explica a pilha tecnológica, as decisões de arquitetura, a estrutura de pastas, como rodar o sistema com Docker, os logins de demonstração de cada perfil, a configuração do Twilio e como executar os testes. A pasta {{docs}} tem a modelagem do banco ({{modelagem.md}}), a documentação do módulo de SMS ({{sms.md}}) e a especificação e o plano dos lembretes. O histórico tem 37 *commits*, distribuídos em três *pull requests* integrados à *branch* principal.');

/* =====================================================================
   6 CONSIDERACOES FINAIS
   ===================================================================== */
H1('6 CONSIDERAÇÕES FINAIS');
P('O objetivo geral foi alcançado na forma de um produto mínimo viável (MVP). O Agennix organiza a agenda da equipe com perfis de acesso, permite que o cliente marque horário pelo *link* público sem criar conta e envia confirmação e lembrete por SMS. Os objetivos específicos de "a" a "g" foram implementados e cobertos por testes automatizados, e o objetivo "h" foi cumprido com o modelo de dados completo, documentado e ligado aos critérios de aceitação. O Quadro 6 resume a situação de cada história.');
QUADRO('Situação das histórias de usuário', [3700, 1600, 3772], ['História', 'Situação', 'Observação'], [
  ['5.1 – Login com autenticação', 'Implementada', '—'],
  ['5.2 – Cadastro e manutenção de agendamentos', 'Implementada', 'Cancelamento sem apagar o registro; alterar agendamento passado pede confirmação'],
  ['5.3 – Lembretes automáticos por SMS', 'Implementada', 'Envio real depende de conta paga do Twilio'],
  ['5.4 – Painel de agendamentos', 'Implementada', 'Visões de dia, semana e mês, com filtros'],
  ['5.5 – Sistema de permissões (RBAC)', 'Implementada', '—'],
  ['5.6 – Painel financeiro', 'Não iniciada', 'Modelada (PAYMENTS e EXPENSES)'],
  ['5.7 – *Endpoints* da API REST', 'Parcial', 'Falta a autenticação por chave de API'],
  ['5.8 – Agendamento pelo atendente', 'Implementada', '—'],
  ['5.9 – Modelagem *multi-tenant*', 'Implementada', 'Chaves estrangeiras compostas ainda não aplicadas'],
  ['5.10 – *Landing page*', 'Não iniciada', 'Rotas criadas no *frontend*'],
  ['5.11 – Assinatura e planos (SaaS)', 'Não iniciada', 'Modelada (PLANS e SUBSCRIPTIONS)'],
  ['5.12 – Agendamento rápido sem login', 'Implementada', '—'],
]);
P('A principal lição do projeto foi colocar as regras críticas no banco de dados. Se o conflito de horário fosse conferido só na aplicação, duas requisições ao mesmo tempo poderiam gravar o mesmo horário. Com a restrição de exclusão do PostgreSQL, isso não acontece. A mesma ideia resolveu o SMS duplicado, com uma restrição de unicidade. Também valeu a pena modelar o banco antes de programar: ao montar o modelo completo e ligá-lo aos critérios de aceitação, a equipe percebeu cedo que faltavam entidades, como a de despesas, necessária para o painel financeiro, e conseguiu implementar o núcleo sem precisar refazer tabelas.');
P('Algumas decisões dependeram de fatores fora do código. O canal dos lembretes mudou de WhatsApp para SMS por causa do risco de banimento do número em integrações não oficiais. Depois, nos testes com a conta gratuita do Twilio, a equipe descobriu que ela só envia modelos de mensagem prontos, então o texto do Agennix só pode ser enviado com uma conta paga. Também foi preciso separar o agendador em um processo próprio para evitar SMS repetidos quando o servidor *web* roda com vários processos.');
P('As principais limitações da versão atual são:');
ALINEAS([
  'a)\to painel financeiro (5.6), a *landing page* de vendas (5.10) e a assinatura recorrente dos planos (5.11) ainda não foram implementados, embora já estejam modelados;',
  'b)\ta API ainda não tem a autenticação por chave ({{X-API-Key}}) prevista para integradores; por enquanto, ela é usada apenas pelo próprio *frontend*, com a sessão do usuário;',
  'c)\to envio real de SMS depende da contratação de uma conta paga do Twilio;',
  'd)\ttodos os profissionais fazem todos os serviços, porque a tabela PROFESSIONAL_SERVICES ainda não foi implementada, e não é possível registrar ausências como férias e folgas, que dependem da tabela TIME_OFF;',
  'e)\to isolamento entre estabelecimentos é garantido pela camada de acesso aos dados; as chaves estrangeiras compostas previstas na modelagem, que reforçariam isso no banco, ainda não foram aplicadas;',
  'f)\to sistema roda apenas localmente e ainda não foi publicado em um provedor de hospedagem.',
]);
P('Como próximos passos, a equipe pretende implementar as histórias que faltam, começando pelo painel financeiro, que já tem o controle de acesso pronto; aplicar as chaves estrangeiras compostas e criar as tabelas de serviços por profissional e de ausências; adicionar a autenticação por chave de API e documentar a API com OpenAPI; deixar cada estabelecimento escolher a antecedência do lembrete e avisar o cliente quando o horário for remarcado ou cancelado; e publicar o sistema em um provedor de nuvem, com integração e entrega contínuas.');

/* =====================================================================
   REFERENCIAS
   ===================================================================== */
body.push(new Paragraph({ heading: HeadingLevel.HEADING_1, pageBreakBefore: true, alignment: AlignmentType.CENTER, children: [new TextRun('REFERÊNCIAS')] }));
const AC = 'Acesso em: 24 nov. 2026.';
const REFS = [
  'ANDERSON, David J. **Kanban**: successful evolutionary change for your technology business. Sequim: Blue Hole Press, 2010.',
  `APSCHEDULER. **Advanced Python Scheduler**: user guide. Versão 3.x. [*S. l.*], 2026. Disponível em: https://apscheduler.readthedocs.io/en/3.x/. ${AC}`,
  'ASSOCIAÇÃO BRASILEIRA DE NORMAS TÉCNICAS. **NBR 6023**: informação e documentação: referências: elaboração. Rio de Janeiro: ABNT, 2018.',
  'ASSOCIAÇÃO BRASILEIRA DE NORMAS TÉCNICAS. **NBR 6028**: informação e documentação: resumo, resenha e recensão: apresentação. Rio de Janeiro: ABNT, 2021.',
  'ASSOCIAÇÃO BRASILEIRA DE NORMAS TÉCNICAS. **NBR 10719**: informação e documentação: relatório técnico e/ou científico: apresentação. Rio de Janeiro: ABNT, 2015.',
  'ASSOCIAÇÃO BRASILEIRA DE NORMAS TÉCNICAS. **NBR 14724**: informação e documentação: trabalhos acadêmicos: apresentação. Rio de Janeiro: ABNT, 2011.',
  `BECK, Kent *et al.* **Manifesto para desenvolvimento ágil de software**. [*S. l.*], 2001. Disponível em: https://agilemanifesto.org/iso/ptbr/manifesto.html. ${AC}`,
  'BOOCH, Grady; RUMBAUGH, James; JACOBSON, Ivar. **UML**: guia do usuário. 2. ed. Rio de Janeiro: Elsevier, 2006.',
  `CHONG, Frederick; CARRARO, Gianpaolo; WOLTER, Roger. **Multi-tenant data architecture**. Redmond: Microsoft Corporation, 2006. Disponível em: https://learn.microsoft.com/en-us/previous-versions/aspnet/aa479086(v=msdn.10). ${AC}`,
  'COHN, Mike. **User stories applied**: for agile software development. Boston: Addison-Wesley, 2004.',
  `DOCKER INC. **Docker Compose**: documentation. [*S. l.*], 2026. Disponível em: https://docs.docker.com/compose/. ${AC}`,
  'ELMASRI, Ramez; NAVATHE, Shamkant B. **Sistemas de banco de dados**. 7. ed. São Paulo: Pearson, 2018.',
  'FIELDING, Roy Thomas. **Architectural styles and the design of network-based software architectures**. 2000. Tese (Doctor of Philosophy in Information and Computer Science) – University of California, Irvine, 2000.',
  `FLASK-LOGIN. **Flask-Login documentation**. [*S. l.*], 2026. Disponível em: https://flask-login.readthedocs.io/. ${AC}`,
  `FLASK-RESTFUL. **Flask-RESTful documentation**. [*S. l.*], 2026. Disponível em: https://flask-restful.readthedocs.io/. ${AC}`,
  'FOWLER, Martin. **Patterns of enterprise application architecture**. Boston: Addison-Wesley, 2002.',
  `GITHUB. **GitHub flow**. [*S. l.*], 2026. Disponível em: https://docs.github.com/en/get-started/using-github/github-flow. ${AC}`,
  'MARTIN, Robert C. **Código limpo**: habilidades práticas do agile software. Rio de Janeiro: Alta Books, 2009.',
  'MERKEL, Dirk. Docker: lightweight Linux containers for consistent development and deployment. **Linux Journal**, Houston, v. 2014, n. 239, mar. 2014.',
  `META. **React**: documentation. [*S. l.*], 2026. Disponível em: https://react.dev/. ${AC}`,
  `MICROSOFT. **TypeScript**: documentation. [*S. l.*], 2026. Disponível em: https://www.typescriptlang.org/docs/. ${AC}`,
  `MIRANDA, Vinícius. **Agennix**: repositório do código-fonte. [*S. l.*]: GitHub, 2026. Disponível em: https://github.com/viniMirandaCpro/agennix. ${AC}`,
  `PALLETS. **Flask documentation**. Versão 3.1.x. [*S. l.*], 2026. Disponível em: https://flask.palletsprojects.com/. ${AC}`,
  'PRESSMAN, Roger S.; MAXIM, Bruce R. **Engenharia de software**: uma abordagem profissional. 9. ed. Porto Alegre: AMGH, 2021.',
  `PYTEST. **pytest documentation**. [*S. l.*], 2026. Disponível em: https://docs.pytest.org/. ${AC}`,
  'SANDHU, Ravi S. *et al.* Role-based access control models. **Computer**, Los Alamitos, v. 29, n. 2, p. 38-47, Feb. 1996.',
  `SCHWABER, Ken; SUTHERLAND, Jeff. **O guia do Scrum**: o guia definitivo para o Scrum: as regras do jogo. [*S. l.*], 2020. Disponível em: https://scrumguides.org/. ${AC}`,
  'SOMMERVILLE, Ian. **Engenharia de software**. 10. ed. São Paulo: Pearson, 2019.',
  `SQLALCHEMY. **SQLAlchemy 2.0 documentation**. [*S. l.*], 2026. Disponível em: https://docs.sqlalchemy.org/en/20/. ${AC}`,
  `TAILWIND LABS. **Tailwind CSS**: documentation. [*S. l.*], 2026. Disponível em: https://tailwindcss.com/docs. ${AC}`,
  `THE POSTGRESQL GLOBAL DEVELOPMENT GROUP. **PostgreSQL 16 documentation**. [*S. l.*], 2026. Disponível em: https://www.postgresql.org/docs/16/. ${AC}`,
  `TWILIO. **Programmable Messaging**: documentation. [*S. l.*], 2026. Disponível em: https://www.twilio.com/docs/messaging. ${AC}`,
  `VERCEL. **Next.js documentation**. [*S. l.*], 2026. Disponível em: https://nextjs.org/docs. ${AC}`,
];
REFS.forEach(r => body.push(new Paragraph({ alignment: AlignmentType.LEFT, spacing: { line: 240, before: 0, after: 240 }, children: runs(r) })));

/* =====================================================================
   DOCUMENTO
   ===================================================================== */
const page = { size: { width: 11906, height: 16838 }, margin: { top: 1701, left: 1701, bottom: 1134, right: 1134, header: 1134, footer: 709 } };
const emptyHF = () => ({ headers: { default: new Header({ children: [new Paragraph('')] }) }, footers: { default: new Footer({ children: [new Paragraph('')] }) } });
const doc = new Document({
  creator: 'Vinícius Miranda, Gabriela de Lima, João Gabriel, Irma Karoline', title: 'Relatório Técnico – Agennix', description: 'Relatório Técnico de Desenvolvimento de Software (Projeto Integrador)',
  features: { updateFields: true },
  styles: {
    default: {
      document: { run: { font: 'Arial', size: 24, color: '000000' }, paragraph: { spacing: { line: 360 } } },
      heading1: { run: { font: 'Arial', size: 24, bold: true, color: '000000' }, paragraph: { spacing: { before: 0, after: 360, line: 360 }, keepNext: true, keepLines: true } },
      heading2: { run: { font: 'Arial', size: 24, bold: false, color: '000000' }, paragraph: { spacing: { before: 360, after: 360, line: 360 }, keepNext: true, keepLines: true } },
      heading3: { run: { font: 'Arial', size: 24, bold: true, color: '000000' }, paragraph: { spacing: { before: 360, after: 360, line: 360 }, keepNext: true, keepLines: true } },
    },
    paragraphStyles: [1, 2, 3].map(n => ({ id: `TOC${n}`, name: `toc ${n}`, basedOn: 'Normal', next: 'Normal', run: { font: 'Arial', size: 24, bold: n !== 2 }, paragraph: { spacing: { line: 360, before: 0, after: 0 } } })),
  },
  sections: [
    { properties: { page }, footers: { default: localAno() }, children: capa },
    { properties: { page: { ...page, pageNumbers: { start: 1 } } }, headers: { default: new Header({ children: [new Paragraph('')] }) }, footers: { default: localAno() }, children: rosto },
    { properties: { page }, ...emptyHF(), children: resumo },
    {
      properties: { page }, footers: { default: new Footer({ children: [new Paragraph('')] }) },
      headers: { default: new Header({ children: [new Paragraph({ alignment: AlignmentType.RIGHT, children: [new TextRun({ children: [PageNumber.CURRENT], size: 20 })] })] }) },
      children: body,
    },
  ],
});
Packer.toBuffer(doc).then(b => { fs.writeFileSync(OUT, b); console.log('ok', OUT, nFig, 'figuras', nQuadro, 'quadros'); });
