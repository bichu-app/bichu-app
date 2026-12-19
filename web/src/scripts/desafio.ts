// O desafio anti-robo dos formularios publicos do site, no navegador
// (ADR-0034 emenda 1). O desenho e o de `admin/src/entrar/captcha.ts`.
//
// So age em `form[data-desafio-chave]`, e o servidor so poe esse atributo
// quando o conteiner tem a chave do destino (`desafio-do-site.ts`). Sem ele,
// este arquivo nao carrega nada de terceiro.
//
// O SCRIPT DO GOOGLE SO CARREGA QUANDO A PESSOA COMECA A PREENCHER: no
// primeiro foco ou toque dentro do formulario, e no envio se ainda nao tiver
// carregado. Quem so le a pagina nao manda nada ao Google.
//
// NO ENVIO o token e colhido, posto no campo escondido, e o formulario segue
// pelo caminho normal (POST ao servidor do site). Se o script nao carregar
// (bloqueador, rede que bloqueia o Google, demora), o envio NAO sai, a pessoa
// le por que, e o que ela escreveu continua na tela: nada navegou.

interface GrecaptchaEnterprise {
  ready(fn: () => void): void;
  execute(chave: string, opcoes: { action: string }): Promise<string>;
}

declare global {
  interface Window {
    grecaptcha?: { enterprise?: GrecaptchaEnterprise };
  }
}

/** Sem resposta do Google em 10 s, a pessoa fica sabendo em vez de esperar. */
const LIMITE_MS = 10_000;

let carregamento: Promise<GrecaptchaEnterprise> | undefined;

function carregar(url: string, chave: string): Promise<GrecaptchaEnterprise> {
  carregamento ??= new Promise<GrecaptchaEnterprise>((resolver, rejeitar) => {
    const script = document.createElement('script');
    // `desistir` so e chamada depois de `relogio` existir: pelo proprio
    // relogio, ou pelos ouvintes do script, que so disparam depois do append.
    const desistir = (motivo: string) => {
      clearTimeout(relogio);
      script.remove();
      rejeitar(new Error(motivo));
    };
    const relogio = setTimeout(() => desistir('o reCAPTCHA nao respondeu a tempo'), LIMITE_MS);
    script.src = `${url}?render=${encodeURIComponent(chave)}`;
    script.async = true;
    script.onload = () => {
      const g = window.grecaptcha?.enterprise;
      if (!g) {
        desistir('grecaptcha ausente depois do carregamento');
        return;
      }
      g.ready(() => {
        clearTimeout(relogio);
        resolver(g);
      });
    };
    script.onerror = () => desistir('o script do reCAPTCHA nao carregou');
    document.head.appendChild(script);
  }).catch((erro: unknown) => {
    // Falhou uma vez, pode dar certo na proxima: a pessoa libera o bloqueador
    // e aperta de novo, sem recarregar a pagina.
    carregamento = undefined;
    throw erro;
  });
  return carregamento;
}

function avisar(regiao: HTMLElement | null, texto: string): void {
  if (!regiao) return;
  regiao.replaceChildren();
  if (texto === '') return;
  const p = document.createElement('p');
  p.className = 'form-aviso';
  p.setAttribute('role', 'alert');
  p.textContent = texto;
  regiao.append(p);
}

for (const formulario of document.querySelectorAll<HTMLFormElement>('form[data-desafio-chave]')) {
  const chave = formulario.dataset.desafioChave ?? '';
  const acao = formulario.dataset.desafioAcao ?? '';
  const url = formulario.dataset.desafioScript ?? '';
  const falha = formulario.dataset.desafioFalha ?? '';
  const campo = formulario.querySelector<HTMLInputElement>('input[name="captcha_token"]');
  const regiao = formulario.querySelector<HTMLElement>('[data-desafio-aviso]');
  const botao = formulario.querySelector<HTMLButtonElement>('button[type="submit"]');
  if (!chave || !acao || !url || !campo) continue;

  const preCarregar = () => {
    void carregar(url, chave).catch(() => undefined);
  };
  formulario.addEventListener('focusin', preCarregar, { once: true });
  formulario.addEventListener('pointerdown', preCarregar, { once: true });

  formulario.addEventListener('submit', (evento) => {
    evento.preventDefault();
    if (botao?.getAttribute('aria-busy') === 'true') return;
    botao?.setAttribute('aria-busy', 'true');
    avisar(regiao, '');
    void (async () => {
      try {
        const g = await carregar(url, chave);
        const token = await g.execute(chave, { action: acao });
        if (!token) throw new Error('o reCAPTCHA nao devolveu token');
        campo.value = token;
        // `submit()` nao dispara este ouvinte de novo, e a validacao dos
        // campos ja passou: o evento `submit` so chega aqui depois dela.
        HTMLFormElement.prototype.submit.call(formulario);
      } catch {
        botao?.removeAttribute('aria-busy');
        avisar(regiao, falha);
      }
    })();
  });
}

// Voltar pelo historico traz a pagina do cache com o botao ainda ocupado e o
// token velho (vence em 2 minutos). Os dois saem.
window.addEventListener('pageshow', (evento) => {
  if (!evento.persisted) return;
  for (const formulario of document.querySelectorAll<HTMLFormElement>('form[data-desafio-chave]')) {
    formulario.querySelector('button[type="submit"]')?.removeAttribute('aria-busy');
    const campo = formulario.querySelector<HTMLInputElement>('input[name="captcha_token"]');
    if (campo) campo.value = '';
  }
});

export {};
