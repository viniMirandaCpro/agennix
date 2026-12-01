// Recorta os prints de ../capturas (saida do capturas.js) na regiao util e grava em ../figuras.
// Uso: osascript -l JavaScript recortes.js <pasta docs/relatorio>
// (o sips -c ignora --cropOffset e sempre recorta pelo centro, por isso o recorte e feito aqui)
ObjC.import('AppKit');
ObjC.import('CoreGraphics');

// nome: [x, y, largura, altura] em pixels da captura (1.5x a tela), origem no canto superior esquerdo
const RECORTES = {
  login: [640, 310, 640, 520],
  'agenda-dia': [0, 0, 1920, 860],
  'agenda-semana': [0, 0, 1920, 1440],
  'agenda-profissional': [0, 0, 1920, 620],
  'novo-agendamento': [577, 178, 766, 784],
  'profissional-expediente': [577, 124, 766, 892],
  servicos: [0, 0, 1920, 510],
  usuarios: [0, 0, 1920, 560],
  publico: [600, 40, 720, 1430],
};

function run(argv) {
  const base = argv[0];
  const out = [];
  for (const [nome, [x, y, w, h]] of Object.entries(RECORTES)) {
    const rep = $.NSBitmapImageRep.imageRepWithData($.NSData.dataWithContentsOfFile(`${base}/capturas/${nome}.png`));
    const cg = $.CGImageCreateWithImageInRect(rep.CGImage, $.CGRectMake(x, y, w, h));
    const crop = $.NSBitmapImageRep.alloc.initWithCGImage(cg);
    if (Number(crop.pixelsWide) !== w || Number(crop.pixelsHigh) !== h) throw new Error(`${nome}: recorte ${crop.pixelsWide}x${crop.pixelsHigh}, esperado ${w}x${h}`);
    crop.representationUsingTypeProperties($.NSBitmapImageFileTypePNG, $.NSDictionary.dictionary).writeToFileAtomically(`${base}/figuras/${nome}.png`, true);
    out.push(`ok ${nome} ${w}x${h}`);
  }
  return out.join('\n');
}
