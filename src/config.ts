// Contatos usados pelos formulários do site.
// Preencha pelo menos um dos dois. O WhatsApp vai com DDI e DDD, só números (ex.: 5511999999999).
export const CONTACT = {
  whatsapp: '5511988810083',
  email: 'thiago.manso@orkestriaos.com.br',
};

// Plataforma (cliente, motorista, torre, rastreio e API)
export const PLATAFORMA = 'https://orkestria-plataforma.vercel.app';
export const LINKS = {
  entrar: `${PLATAFORMA}/entrar`,
  criarEmpresa: `${PLATAFORMA}/entrar?empresa`,
  motorista: `${PLATAFORMA}/entrar?motorista`,
  ponto: `${PLATAFORMA}/entrar?ponto`,
  rastreio: `${PLATAFORMA}/r`,
  desenvolvedores: `${PLATAFORMA}/desenvolvedores`,
};

export function hasContact() {
  return Boolean(CONTACT.whatsapp || CONTACT.email);
}

// Abre o WhatsApp (ou, sem número, o e-mail) com a mensagem já escrita.
export function sendContact(subject: string, lines: string[]) {
  const body = [subject, '', ...lines].join('\n');
  if (CONTACT.whatsapp) {
    window.open(`https://wa.me/${CONTACT.whatsapp}?text=${encodeURIComponent(body)}`, '_blank', 'noopener');
    return true;
  }
  if (CONTACT.email) {
    window.location.href = `mailto:${CONTACT.email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(lines.join('\n'))}`;
    return true;
  }
  return false;
}
