/**
 * Seletor de seções da página Recursos (abas que trocam o painel).
 * Melhoria progressiva: sem JS, todos os painéis ficam visíveis em sequência
 * (o atributo `hidden` só é aplicado aqui). Com JS, uma aba por vez, com as
 * setas do teclado navegando entre as abas (padrão ARIA de tablist).
 */
function montar(raiz: HTMLElement): void {
  const abas = Array.from(raiz.querySelectorAll<HTMLButtonElement>('[data-aba]'));
  const paineis = Array.from(raiz.querySelectorAll<HTMLElement>('[data-painel]'));
  if (abas.length === 0) return;

  const mostrar = (id: string) => {
    abas.forEach((a) => a.setAttribute('aria-selected', String(a.dataset.aba === id)));
    paineis.forEach((p) => (p.hidden = p.dataset.painel !== id));
  };

  // Com JS o seletor funciona: esconde todos menos o primeiro ativo.
  const inicial = abas.find((a) => a.getAttribute('aria-selected') === 'true') ?? abas[0];
  if (!inicial) return;
  mostrar(inicial.dataset.aba!);

  abas.forEach((aba, i) => {
    aba.addEventListener('click', () => mostrar(aba.dataset.aba!));
    aba.addEventListener('keydown', (e: KeyboardEvent) => {
      let alvo = -1;
      if (e.key === 'ArrowRight') alvo = (i + 1) % abas.length;
      else if (e.key === 'ArrowLeft') alvo = (i - 1 + abas.length) % abas.length;
      if (alvo < 0) return;
      e.preventDefault();
      abas[alvo]!.focus();
      mostrar(abas[alvo]!.dataset.aba!);
    });
  });
}

document.querySelectorAll<HTMLElement>('[data-seletor]').forEach(montar);

export {};
