/**
 * Melhoria progressiva do carrossel "O que a comunidade faz".
 *
 * Sem JS: o atributo `data-sem-js` deixa setas e pontos escondidos e vale a
 * rolagem nativa com scroll-snap (um cartao por vez no telefone). Com JS:
 * revelamos os controles, navegamos de pagina em pagina de forma circular e
 * mantemos o ponto ativo em sincronia com a rolagem (inclusive quando o usuario
 * arrasta). Respeita "prefers-reduced-motion".
 */
type Carrossel = HTMLElement;

function montar(raiz: Carrossel): void {
  const janela = raiz.querySelector<HTMLElement>('[data-janela]');
  const trilha = raiz.querySelector<HTMLElement>('[data-trilha]');
  const pontos = raiz.querySelector<HTMLElement>('[data-pontos]');
  const anterior = raiz.querySelector<HTMLButtonElement>('[data-anterior]');
  const proximo = raiz.querySelector<HTMLButtonElement>('[data-proximo]');
  if (!janela || !trilha) return;

  const cartoes = Array.from(trilha.children) as HTMLElement[];
  if (cartoes.length === 0) return;

  const suave: ScrollBehavior = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';

  // Com JS os controles passam a funcionar: liberamos a exibicao.
  raiz.removeAttribute('data-sem-js');

  const passo = (): number => {
    if (cartoes.length > 1) return cartoes[1]!.offsetLeft - cartoes[0]!.offsetLeft;
    return cartoes[0]!.offsetWidth;
  };
  const porPagina = (): number => Math.max(1, Math.round(janela.clientWidth / passo()));
  const ultimo = (): number => janela.scrollWidth - janela.clientWidth;

  const irPara = (x: number) => janela.scrollTo({ left: x, behavior: suave });

  const avancar = () => {
    if (janela.scrollLeft >= ultimo() - 4) irPara(0);
    else irPara(janela.scrollLeft + passo() * porPagina());
  };
  const voltar = () => {
    if (janela.scrollLeft <= 4) irPara(ultimo());
    else irPara(janela.scrollLeft - passo() * porPagina());
  };
  proximo?.addEventListener('click', avancar);
  anterior?.addEventListener('click', voltar);

  // Pontos: um por cartao, refletem o cartao mais a esquerda visivel.
  const botoesPonto: HTMLButtonElement[] = [];
  if (pontos) {
    pontos.removeAttribute('aria-hidden');
    pontos.replaceChildren();
    cartoes.forEach((_, i) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'ponto';
      b.setAttribute('aria-label', `Ir para o cartão ${i + 1} de ${cartoes.length}`);
      b.addEventListener('click', () => irPara(cartoes[i]!.offsetLeft - trilha.offsetLeft));
      pontos.appendChild(b);
      botoesPonto.push(b);
    });
  }

  let ativo = -1;
  const marcar = () => {
    const i = Math.min(cartoes.length - 1, Math.round(janela.scrollLeft / passo()));
    if (i === ativo) return;
    ativo = i;
    botoesPonto.forEach((b, j) => {
      if (j === i) b.setAttribute('aria-current', 'true');
      else b.removeAttribute('aria-current');
    });
  };
  marcar();

  let agendado = 0;
  janela.addEventListener('scroll', () => {
    if (agendado) return;
    agendado = requestAnimationFrame(() => { agendado = 0; marcar(); });
  }, { passive: true });

  janela.addEventListener('keydown', (e: KeyboardEvent) => {
    if (e.key === 'ArrowRight') { e.preventDefault(); avancar(); }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); voltar(); }
  });
}

document.querySelectorAll<Carrossel>('[data-carrossel]').forEach(montar);

export {};
