import { useEffect, useState } from 'react';
import { View, Text, Alert, Platform, Share, Pressable } from 'react-native';
import { router } from 'expo-router';
import Constants from 'expo-constants';
import Tela from '../../componentes/Tela';
import { Botao, Cartao, Mensagem } from '../../componentes/ui';
import Avatar from '../../componentes/Avatar';
import { abrirSuporte } from '../../componentes/Assinar';
import { api } from '../../servicos/api';
import { trocarPerfil } from '../../componentes/ExigePerfil';
import { apagarToken } from '../../servicos/sessao';
import { OPCOES, useEscala, definirEscala } from '../../servicos/letras';
import { formatarCelular } from '../../lib/validacao';
import { cor, fonte } from '../../tema';

function Grupo({ titulo, children }) {
  return (
    <View style={{ gap: 8 }}>
      <Text style={{ fontFamily: fonte.titulo, fontSize: 17, color: cor.texto, marginTop: 6 }} accessibilityRole="header">{titulo}</Text>
      <View style={{ borderRadius: 18, backgroundColor: cor.folha, borderWidth: 1, borderColor: cor.borda, overflow: 'hidden' }}>{children}</View>
    </View>
  );
}
const MEU_PERFIL = [
  { valor: 'oferece', titulo: 'Ofereço serviço ou transporte' },
  { valor: 'precisa', titulo: 'Preciso de serviço ou frete' },
  { valor: 'ambos', titulo: 'Os dois' },
];
/** O perfil decide quais áreas aparecem. Trocar não apaga nada que a pessoa já publicou. */
function PerfilDaConta({ usuario, pro, aoMudar }) {
  const [erro, setErro] = useState(null);
  const atual = usuario.fornecedor && usuario.contratante ? 'ambos' : usuario.fornecedor ? 'oferece' : 'precisa';
  async function escolher(v) {
    if (v === atual) return;
    if (v === 'ambos' && !pro) { router.push('/planos'); return; } // "Os dois" é do Plano Pró
    setErro(null);
    try { await trocarPerfil(v); aoMudar(); } catch (e) { setErro(e.message); }
  }
  return (
    <View style={{ gap: 8 }}>
      {MEU_PERFIL.map((o) => (
        <Pressable key={o.valor} onPress={() => escolher(o.valor)} accessibilityRole="radio" accessibilityState={{ checked: atual === o.valor }}
          style={{ minHeight: 48, justifyContent: 'center', paddingHorizontal: 14, borderRadius: 12, borderWidth: 1.5, borderColor: atual === o.valor ? cor.dourado : cor.borda, backgroundColor: atual === o.valor ? cor.ouroClaro : cor.folha }}>
          <Text style={{ fontFamily: fonte.forte, fontSize: 14, color: cor.texto }}>{atual === o.valor ? '✓ ' : ''}{o.titulo}{o.valor === 'ambos' && !pro ? '  ·  Plano Pró' : ''}</Text>
        </Pressable>
      ))}
      <Mensagem tipo="aviso">{pro
        ? 'Com "Os dois" você vê todas as áreas do app, e a tela pode ficar cheia de informação se uma das partes não for a sua rotina. Se não precisar das duas, escolha só um lado.'
        : '"Os dois" é do Plano Pró, para empresas que oferecem serviço e também contratam. No seu plano, escolha um lado. Dá para trocar quando quiser.'}</Mensagem>
      {erro && <Mensagem>{erro}</Mensagem>}
    </View>
  );
}

function Item({ titulo, sub, aoTocar }) {
  return (
    <Pressable onPress={aoTocar} accessibilityRole="button" style={({ pressed }) => [{ minHeight: 56, paddingHorizontal: 16, paddingVertical: 10, flexDirection: 'row', alignItems: 'center', gap: 8, borderBottomWidth: 1, borderBottomColor: cor.borda }, pressed && { backgroundColor: cor.verdeClaro }]}>
      <View style={{ flex: 1 }}>
        <Text style={{ fontFamily: fonte.media, fontSize: 15, color: cor.texto }}>{titulo}</Text>
        {sub ? <Text style={{ fontFamily: fonte.normal, fontSize: 12, color: cor.textoApagado, marginTop: 2 }}>{sub}</Text> : null}
      </View>
      <Text style={{ fontFamily: fonte.forte, fontSize: 20, color: cor.textoApagado }}>›</Text>
    </Pressable>
  );
}

function TamanhoDasLetras() {
  const atual = useEscala();
  return (
    <View style={{ padding: 16, gap: 10 }}>
      <Text style={{ fontFamily: fonte.media, fontSize: 15, color: cor.texto }}>Tamanho das letras</Text>
      <View style={{ flexDirection: 'row', gap: 8 }} accessibilityRole="radiogroup">
        {OPCOES.map((o) => (
          <Pressable key={o.valor} onPress={() => definirEscala(o.valor)} accessibilityRole="radio" accessibilityState={{ checked: atual === o.valor }}
            style={{ flex: 1, minHeight: 48, borderRadius: 12, borderWidth: 1, borderColor: atual === o.valor ? cor.dourado : cor.borda, backgroundColor: atual === o.valor ? cor.dourado : cor.folha, alignItems: 'center', justifyContent: 'center' }}>
            <Text style={{ fontFamily: fonte.media, fontSize: 13, color: atual === o.valor ? '#FFFFFF' : cor.textoSuave }}>{o.nome}</Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

function Linha({ rotulo, valor }) {
  return (
    <View style={{ gap: 2 }}>
      <Text style={{ fontFamily: fonte.normal, fontSize: 13, color: cor.textoApagado }}>{rotulo}</Text>
      <Text style={{ fontFamily: fonte.forte, fontSize: 16, color: cor.texto }}>{valor}</Text>
    </View>
  );
}

export default function Conta() {
  const [me, setMe] = useState(null);
  const [erro, setErro] = useState(null);
  const [perfil, setPerfil] = useState(null);
  useEffect(() => { api('/me').then(setMe).catch((e) => setErro(e.message)); api('/me/perfil').then(setPerfil).catch(() => {}); }, []);

  async function sair() {
    try { await api('/auth/sair', { metodo: 'POST' }); } catch { /* mesmo sem internet, sai deste celular */ }
    await apagarToken();
    router.replace('/entrada');
  }

  async function baixarDados() {
    try {
      const d = await api('/me/dados');
      const texto = JSON.stringify(d, null, 2);
      if (Platform.OS === 'web' && typeof document !== 'undefined') {
        const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([texto], { type: 'application/json' })); a.download = 'meus-dados-agrovinc.json'; a.click();
      } else await Share.share({ title: 'Meus dados da AGROVINC', message: texto });
    } catch (e) { setErro(e.message); }
  }

  function excluir() {
    Alert.alert('Excluir sua conta?', 'Seus dados, anúncios e histórico serão apagados. Isso não pode ser desfeito.\n\nSe você assina pela loja, cancele também a assinatura nas configurações da Google Play ou da App Store.', [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Excluir conta', style: 'destructive', onPress: async () => {
        try { await api('/me', { metodo: 'DELETE' }); await apagarToken(); router.replace('/entrada'); } catch (e) { setErro(e.message); }
      } },
    ]);
  }

  const u = me?.usuario;
  return (
    <Tela compacto titulo="Minha conta" subtitulo={null}>
      {u && (<>
        <Pressable onPress={() => router.push(`/perfil/${u.id}`)} accessibilityRole="button" accessibilityLabel="Ver como os outros veem o meu perfil"
          style={{ flexDirection: 'row', alignItems: 'center', gap: 14, padding: 14, borderRadius: 20, backgroundColor: cor.folha, borderWidth: 1, borderColor: cor.borda }}>
          <Avatar logo={perfil?.logo} iniciais={String(perfil?.nomeEmpresa || u.nome).trim().split(/\s+/).slice(0, 2).map((x) => x[0]?.toUpperCase()).join('')} tamanho={64} nome={perfil?.nomeEmpresa || u.nome} />
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={{ fontFamily: fonte.titulo, fontSize: 18, color: cor.texto }} numberOfLines={2}>{perfil?.nomeEmpresa || u.nome}</Text>
            <Text style={{ fontFamily: fonte.normal, fontSize: 12, color: cor.textoSuave }}>{[u.profissao, `${u.cidade}-${u.uf}`].filter(Boolean).join(' · ')}</Text>
            <Text style={{ fontFamily: fonte.forte, fontSize: 12, color: perfil?.verificado ? cor.ok : cor.dourado }}>{perfil?.verificado ? '✓ Identidade confirmada' : 'Ver meu perfil público ›'}</Text>
          </View>
        </Pressable>
        <Cartao>
          <Linha rotulo="Nome" valor={u.nome} />
          <Linha rotulo="WhatsApp" valor={formatarCelular(u.whatsapp.slice(2))} />
          <Linha rotulo="Cidade" valor={`${u.cidade} - ${u.uf}`} />
          {u.profissao ? <Linha rotulo="Ocupação" valor={u.profissao} /> : null}
          {me.planoNome ? <Linha rotulo="Seu plano" valor={me.planoNome} /> : null}
        </Cartao>
      </>)}
      {u && !u.temSenha && (
        <Mensagem tipo="aviso">Dica: cadastre uma senha em "Trocar senha" para entrar sem precisar de código toda vez.</Mensagem>
      )}
      {erro && <Mensagem>{erro}</Mensagem>}
      <Grupo titulo="Ajuda para usar">
        <Item titulo="Como usar o app" sub="Passo a passo, do começo" aoTocar={() => router.push('/primeiros-passos')} />
      </Grupo>

      <Grupo titulo="O que eu faço aqui">
        <Item titulo="Meus pedidos e negócios" sub="Orçamentos, propostas e entregas" aoTocar={() => router.push('/meus-negocios')} />
        <Item titulo="Minhas conversas" aoTocar={() => router.push('/conversas')} />
        <Item titulo="Anúncios salvos" aoTocar={() => router.push('/favoritos')} />
        <Item titulo="Avisos" aoTocar={() => router.push('/notificacoes')} />
      </Grupo>

      {u && <Grupo titulo="Meu perfil: o que eu faço aqui">
        <PerfilDaConta usuario={u} pro={me?.plano === 'pro'} aoMudar={() => api('/me').then(setMe).catch(() => {})} />
      </Grupo>}

      {(!u || u.fornecedor) && <Grupo titulo="Para quem oferece serviço ou transporte">
        <Item titulo="Confirmar minha identidade" sub="Selo de verificado no seu perfil" aoTocar={() => router.push('/verificacao')} />
        <Item titulo="Calculadora de frete" sub="Custo da viagem e quanto cobrar (Plano Básico)" aoTocar={() => router.push('/calculadora-frete')} />
        <Item titulo="Oportunidades" sub="Pedidos de clientes por perto" aoTocar={() => router.push('/oportunidades')} />
        <Item titulo="Meus anúncios" aoTocar={() => router.push('/meus-anuncios')} />
        <Item titulo="Meus veículos" sub="Cadastre uma vez e use nos anúncios" aoTocar={() => router.push('/meus-veiculos')} />
        <Item titulo="Na Estrada" sub="Publique sua rota e ache carga para o retorno" aoTocar={() => router.push('/estrada')} />
        {(me?.frota || me?.plano === 'pro') ? <Item titulo="Gestão de frotas" sub="Equipe, motoristas e relatório" aoTocar={() => router.push('/frota')} /> : null}
      </Grupo>}

      {(!u || u.contratante) && <Grupo titulo="Para quem precisa transportar">
        <Item titulo="Preciso de máquina ou serviço" sub="Publique e receba respostas com valor" aoTocar={() => router.push('/preciso')} />
        <Item titulo="Minhas cargas" sub="Publique e receba ofertas de motoristas" aoTocar={() => router.push('/cargas')} />
      </Grupo>}

      <Grupo titulo="Minha conta">
        <Item titulo="Editar meu perfil" sub="Logo, fotos da empresa, apresentação, CNPJ e WhatsApp" aoTocar={() => router.push('/editar-perfil')} />
        <Item titulo="Planos" sub={me?.planoNome ? `Seu plano: ${me.planoNome}` : null} aoTocar={() => router.push('/planos')} />
        <Item titulo="Trocar senha" aoTocar={() => router.push('/trocar-senha')} />
        <Item titulo="Pessoas bloqueadas" aoTocar={() => router.push('/bloqueados')} />
      </Grupo>

      <Grupo titulo="Leitura">
        <TamanhoDasLetras />
      </Grupo>

      <Grupo titulo="Ajuda e privacidade">
        <Item titulo="Falar com o suporte" aoTocar={abrirSuporte} />
        <Item titulo="Termos de Uso e Privacidade" aoTocar={() => router.push('/termos')} />
        <Item titulo="Baixar meus dados" aoTocar={baixarDados} />
      </Grupo>

      <Botao titulo="Sair deste celular" tipo="contorno" aoTocar={sair} />
      <Botao tipo="link" titulo="Excluir minha conta" aoTocar={excluir} />
      <Text style={{ fontFamily: fonte.normal, fontSize: 12, color: cor.textoApagado, textAlign: 'center' }}>Versão {Constants.expoConfig?.version ?? '1.0.0'}</Text>
    </Tela>
  );
}
