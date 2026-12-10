// Mensagens de validação dos formulários EM PORTUGUÊS.
//
// A validação é nativa do HTML (`required`, `type="email"`, `minlength`...), e a
// bolha que o navegador mostra segue o idioma DELE, não o da página: quem usa o
// navegador em inglês via "Please fill out this field". Aqui trocamos o texto de
// cada recusa por um em português, claro e específico ao campo, via a API de
// validação (`setCustomValidity`). A mensagem é limpa assim que a pessoa mexe no
// campo, para o navegador reavaliar o estado nativo na próxima tentativa.

type Campo = HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement;

function mensagem(campo: Campo): string {
  const v = campo.validity;
  const tipo = campo instanceof HTMLInputElement ? campo.type : '';

  if (v.valueMissing) {
    if (campo instanceof HTMLSelectElement) return 'Escolha uma opção.';
    if (tipo === 'checkbox') return 'Marque esta opção para continuar.';
    if (tipo === 'email') return 'Informe seu e-mail.';
    return 'Preencha este campo.';
  }
  if (v.typeMismatch && tipo === 'email') return 'Digite um e-mail válido, por exemplo nome@exemplo.com.';
  if (v.tooShort && campo instanceof HTMLInputElement) return `Use pelo menos ${campo.minLength} caracteres.`;
  if (v.tooLong && campo instanceof HTMLInputElement) return `Use no máximo ${campo.maxLength} caracteres.`;
  if (v.patternMismatch) return 'Confira o formato deste campo.';
  if (v.rangeUnderflow || v.rangeOverflow || v.stepMismatch || v.badInput) return 'Confira o valor deste campo.';
  return '';
}

function ligar(campo: Campo): void {
  // `invalid` não sobe na árvore: é ouvido no próprio campo.
  campo.addEventListener('invalid', () => campo.setCustomValidity(mensagem(campo)));
  const limpar = (): void => campo.setCustomValidity('');
  campo.addEventListener('input', limpar);
  campo.addEventListener('change', limpar);
}

for (const campo of document.querySelectorAll<Campo>('input, textarea, select')) ligar(campo);
