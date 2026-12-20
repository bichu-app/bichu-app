import modulo from './diretorio.module.css';

/**
 * As classes do `diretorio.module.css` como `string` (o modulo devolve
 * `string | undefined` por causa do `noUncheckedIndexedAccess`).
 */
const classe = (nome: string): string => modulo[nome] ?? '';

export const estilo = {
  colContato: classe('colContato'),
  colDecisao: classe('colDecisao'),
  colContatoPublico: classe('colContatoPublico'),
  apoio: classe('apoio'),
  celula: classe('celula'),
  situacoes: classe('situacoes'),
  ajudaDaSituacao: classe('ajudaDaSituacao'),
  imagens: classe('imagens'),
  rodapeNoCartao: classe('rodapeNoCartao'),
} as const;
