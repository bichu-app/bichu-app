// ENTRADA DAS SECOES AO ROLAR (cliente, 28/11/2026: "crie umas animacoes
// legais, movimentos") e O CABECALHO QUE ENCOLHE (cliente, 03/12/2026: "crie
// alguns efeitos, algumas interacoes"). E o unico JavaScript do site
// institucional: o resto do movimento, inclusive a plaquinha que vira e as
// abas da Rede que se escolhem, e CSS.
//
// A REGRA QUE ESTE ARQUIVO PROTEGE: sem JavaScript, TODO o conteudo aparece.
// Por isso nada no CSS esconde elemento por conta propria. Quem esconde e este
// script, pondo a classe `entra--espera` em quem esta ABAIXO da dobra, e quem
// mostra e ele tambem, trocando por `entra--chegou` quando o elemento entra na
// tela. Se o script nao rodar (bloqueado, erro, navegador sem
// IntersectionObserver), nenhuma classe e posta e a pagina fica inteira.
//
// O QUE JA ESTA NA TELA quando a pagina abre NAO pisca: o primeiro aviso do
// observador diz quem esta visivel, e esses nunca recebem `entra--espera`.
//
// MOVIMENTO REDUZIDO: com `prefers-reduced-motion: reduce` o script sai antes
// de observar qualquer coisa. O CSS das duas classes tambem esta dentro de
// `@media (prefers-reduced-motion: no-preference)`, entao as duas travas sao
// independentes.
//
// CSP: modulo empacotado pelo Astro, servido de 'self' ou com hash na
// politica. So troca classe; nao escreve `style`, nao cria elemento.
const ALVOS = [
  '.secao__cabecalho', '.cartao', '.demo', '.mapa__item', '.duo > *', '.faixa', '.rede__abas', '.rede__maquete',
  '.instagram', '.cartao-evento', '.faq__rodape', '.nota-larga',
].join(',');

const parado = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

if (!parado && 'IntersectionObserver' in window) {
  const observador = new IntersectionObserver(
    (entradas) => {
      for (const entrada of entradas) {
        const alvo = entrada.target;
        if (entrada.isIntersecting) {
          if (alvo.classList.contains('entra--espera')) alvo.classList.replace('entra--espera', 'entra--chegou');
          observador.unobserve(alvo);
        } else if (entrada.boundingClientRect.top > 0) {
          // So quem esta ABAIXO da tela espera. O que ficou para cima (pagina
          // aberta numa ancora, ou recarregada no meio) continua como esta.
          alvo.classList.add('entra--espera');
        }
      }
    },
    { rootMargin: '0px 0px -8% 0px' },
  );
  for (const alvo of document.querySelectorAll('main ' + ALVOS.split(',').join(', main '))) observador.observe(alvo);
}

// O CABECALHO ENCOLHE DEPOIS DOS PRIMEIROS PIXELS DE ROLAGEM. So troca uma
// classe, e o CSS dela so mexe em `transform` e sombra: a altura que o layout
// enxerga nao muda, e por isso a pagina nao pula. Com movimento reduzido o
// cabecalho fica do tamanho de sempre.
const cabecalho = document.querySelector('.cabecalho');
if (!parado && cabecalho) {
  const medir = () => cabecalho.classList.toggle('cabecalho--rolado', window.scrollY > 24);
  window.addEventListener('scroll', medir, { passive: true });
  medir();
}
