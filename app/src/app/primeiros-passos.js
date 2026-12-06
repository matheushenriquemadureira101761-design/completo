import { View, Text } from 'react-native';
import { router } from 'expo-router';
import Tela from '../componentes/Tela';
import { Botao, Texto } from '../componentes/ui';
import { usePerfil } from '../componentes/ExigePerfil';
import { cor, fonte, raio } from '../tema';

// Manualzinho do app: passos curtos, na ordem, cada um com um botão que leva direto para a tela certa.
// Muda conforme o perfil escolhido (quem oferece, quem precisa, ou os dois).
const PASSOS = {
  oferece: [
    { titulo: 'Cadastre seu veículo ou serviço', texto: 'Conte qual caminhão, máquina ou serviço você tem. Só precisa fazer uma vez.', botao: 'Cadastrar veículo', ir: '/veiculo/novo' },
    { titulo: 'Avise por onde vai passar', texto: 'Se você é motorista, publique sua rota. Quem tem carga na sua direção vai te achar.', botao: 'Publicar minha rota', ir: '/estrada' },
    { titulo: 'Anuncie o que você oferece', texto: 'Faça um anúncio com fotos e preço. Aparece para quem procura na sua região.', botao: 'Fazer um anúncio', ir: '/(abas)/anunciar' },
    { titulo: 'Veja quem precisa de você', texto: 'Pedidos de clientes perto de você. Responda com um valor.', botao: 'Ver pedidos por perto', ir: '/oportunidades' },
  ],
  precisa: [
    { titulo: 'Diga o que você precisa', texto: 'Escreva o que quer: colheitadeira, frete, mecânico. Quem tem responde com um valor.', botao: 'Fazer meu pedido', ir: '/preciso' },
    { titulo: 'Procure perto de você', texto: 'Veja anúncios de máquinas, fretes e serviços na sua região.', botao: 'Procurar agora', ir: '/(abas)/buscar' },
    { titulo: 'Peça aviso de motorista', texto: 'Escolha sua cidade e receba aviso quando um motorista for passar por perto.', botao: 'Criar um aviso', ir: '/estrada' },
    { titulo: 'Consulte o Guia da região', texto: 'Oficinas, drones, guincho e outras empresas perto de você, com telefone.', botao: 'Abrir o guia', ir: '/guia' },
  ],
};
const COMUM = [
  { titulo: 'Converse e feche negócio', texto: 'Toda conversa fica em "Conversas". Combine o valor e a data ali mesmo.', botao: 'Abrir minhas conversas', ir: '/conversas' },
  { titulo: 'Acompanhe tudo', texto: 'Pedidos, propostas e entregas ficam em "Meus pedidos e negócios".', botao: 'Ver meus negócios', ir: '/meus-negocios' },
];

function Passo({ n, p }) {
  return (
    <View style={{ gap: 8, padding: 16, borderRadius: raio.cartao, backgroundColor: cor.folha, borderWidth: 1, borderColor: cor.borda }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <View style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: cor.dourado, alignItems: 'center', justifyContent: 'center' }}>
          <Text style={{ fontFamily: fonte.forte, fontSize: 16, color: '#FFFFFF' }}>{n}</Text>
        </View>
        <Text style={{ flex: 1, fontFamily: fonte.forte, fontSize: 17, color: cor.texto }}>{p.titulo}</Text>
      </View>
      <Text style={{ fontFamily: fonte.normal, fontSize: 15, lineHeight: 22, color: cor.textoSuave }}>{p.texto}</Text>
      <Botao tipo="contorno" titulo={p.botao} aoTocar={() => router.push(p.ir)} />
    </View>
  );
}

export default function PrimeirosPassos() {
  const perfil = usePerfil();
  const lista = [
    ...(perfil.oferece ? PASSOS.oferece : []),
    ...(perfil.precisa ? PASSOS.precisa : []),
    ...COMUM,
  ];
  return (
    <Tela compacto titulo="Como usar o app" subtitulo="Passo a passo, do começo">
      <Botao tipo="link" titulo="Voltar" aoTocar={() => (router.canGoBack() ? router.back() : router.replace('/inicio'))} />
      <View style={{ gap: 6, padding: 14, borderRadius: raio.cartao, backgroundColor: cor.ouroClaro, borderWidth: 1, borderColor: cor.ouro }}>
        <Text style={{ fontFamily: fonte.forte, fontSize: 15, color: cor.ouroEscuro }}>Letras pequenas?</Text>
        <Texto style={{ color: cor.ouroEscuro }}>Em Minha conta, no bloco "Leitura", escolha "Bem grande".</Texto>
        <Botao tipo="link" titulo="Ir para Minha conta" aoTocar={() => router.push('/(abas)/conta')} />
      </View>
      {lista.map((p, i) => <Passo key={p.titulo} n={i + 1} p={p} />)}
      <Texto suave centro>Dúvida? Em Minha conta tem o botão de suporte.</Texto>
    </Tela>
  );
}
