// Dados de contato centralizados — altere aqui e o site inteiro atualiza.
export const SITE = {
  nome: 'Fisconti Soluções Contábeis',
  descricao:
    'Contabilidade descomplicada para pequenas e médias empresas, MEI, profissionais da saúde, advogados e produtores rurais. Atendimento humanizado, online e presencial.',
  whatsapp: '5575992476046',
  whatsappExibicao: '(75) 99247-6046',
  email: 'fisconti@fisconti.com.br',
  instagram: [
    { handle: '@fisconticontabilidade', url: 'https://instagram.com/fisconticontabilidade' },
    { handle: '@contador.ronipires', url: 'https://instagram.com/contador.ronipires' },
  ],
  cidade: 'Sátiro Dias – BA',
  // TODO: endereço completo, CNPJ e CRC pendentes com o cliente
  endereco: 'Sátiro Dias – BA',
  // Ponto exato do escritório no mapa (seção "Onde estamos" e página /como-chegar)
  coordenadas: { lat: -11.606186866760254, lng: -38.581077575683594 },
  cnpj: '',
  crc: '',
};

const ponto = `${SITE.coordenadas.lat},${SITE.coordenadas.lng}`;
export const MAPA = {
  embed: `https://maps.google.com/maps?q=${ponto}&z=17&hl=pt-BR&output=embed`,
  rota: `https://www.google.com/maps/dir/?api=1&destination=${ponto}`,
  waze: `https://waze.com/ul?ll=${ponto}&navigate=yes`,
  apple: `https://maps.apple.com/?daddr=${ponto}`,
  local: `https://www.google.com/maps/search/?api=1&query=${ponto}`,
};

export function linkWhatsApp(mensagem = 'Olá! Vim pelo site e gostaria de falar com a Fisconti.') {
  return `https://wa.me/${SITE.whatsapp}?text=${encodeURIComponent(mensagem)}`;
}
