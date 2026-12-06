import { useEffect, useState } from 'react';
import { router } from 'expo-router';
import Tela from '../componentes/Tela';
import { Botao, Campo, Mensagem, Texto } from '../componentes/ui';
import { View, Image, Pressable, Text } from 'react-native';
import { api } from '../servicos/api';
import { pegarFoto, escolherOrigem } from '../lib/foto';
import Avatar from '../componentes/Avatar';
import { urlCompleta } from '../componentes/marketplace';
import { cor, fonte } from '../tema';
import { tratarErroDeAcesso } from '../servicos/erros';
import { formatarCelular, validarCelular, normalizarDocumento, validaCNPJ } from '../lib/validacao';

/** O titular completa o perfil: ocupação (aparece ao lado do nome), CNPJ (opcional) e telefone de contato. */
export default function EditarPerfil() {
  const [novo, setNovo] = useState('');
  const [codigo, setCodigo] = useState('');
  const [etapa, setEtapa] = useState('inicio'); // inicio | codigo | pronto
  const [trocando, setTrocando] = useState(false);
  const [erroNumero, setErroNumero] = useState(null);
  const erroNovo = novo.trim() ? validarCelular(novo) : null;
  async function pedirCodigo() {
    setErroNumero(null); setTrocando(true);
    try { await api('/me/numero/codigo', { metodo: 'POST', corpo: { whatsapp: novo } }); setEtapa('codigo'); } catch (e) { setErroNumero(e.message); } finally { setTrocando(false); }
  }
  async function confirmarNumero() {
    setErroNumero(null); setTrocando(true);
    try { await api('/me/numero', { metodo: 'POST', corpo: { whatsapp: novo, codigo } }); setEtapa('pronto'); } catch (e) { setErroNumero(e.message); } finally { setTrocando(false); }
  }
  const [nomeEmpresa, setNomeEmpresa] = useState('');
  const [sobre, setSobre] = useState('');
  const [logo, setLogo] = useState(null);
  const [fotos, setFotos] = useState([]);
  const [nomePessoa, setNomePessoa] = useState('');
  const [enviandoFoto, setEnviandoFoto] = useState(false);
  async function trocarLogo() {
    const origem = await escolherOrigem(); if (!origem) return;
    setErro(null); setEnviandoFoto(true);
    try { const f = await pegarFoto(origem, { largura: 512, quadrada: true }); if (f) setLogo((await api('/me/logo', { metodo: 'POST', corpo: { base64: f.base64 } })).logo); }
    catch (e) { setErro(e.message); } finally { setEnviandoFoto(false); }
  }
  async function tirarLogo() { try { await api('/me/logo', { metodo: 'DELETE' }); setLogo(null); } catch (e) { setErro(e.message); } }
  async function novaFoto() {
    const origem = await escolherOrigem(); if (!origem) return;
    setErro(null); setEnviandoFoto(true);
    try { const f = await pegarFoto(origem); if (f) { const r = await api('/me/fotos', { metodo: 'POST', corpo: { base64: f.base64 } }); setFotos((l) => [...l, r]); } }
    catch (e) { setErro(e.message); } finally { setEnviandoFoto(false); }
  }
  async function tirarFoto(id) { try { await api(`/me/fotos/${id}`, { metodo: 'DELETE' }); setFotos((l) => l.filter((x) => x.id !== id)); } catch (e) { setErro(e.message); } }
  const [profissao, setProfissao] = useState('');
  const [cnpj, setCnpj] = useState('');
  const [telefone, setTelefone] = useState('');
  const [carregado, setCarregado] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState(null);

  useEffect(() => {
    api('/me/perfil').then((r) => { setNomeEmpresa(r.nomeEmpresa); setSobre(r.sobre); setLogo(r.logo); setFotos(r.fotos); }).catch(() => {});
    api('/me').then(({ usuario: u }) => {
      setNomePessoa(u.nome ?? '');
      setProfissao(u.profissao ?? ''); setCnpj(u.cnpj ?? ''); setTelefone(u.telefone ? formatarCelular(u.telefone) : ''); setCarregado(true);
    }).catch(async (e) => { if (!(await tratarErroDeAcesso(e))) setErro(e.message); });
  }, []);

  const cnpjLimpo = normalizarDocumento(cnpj);
  const erroCnpj = cnpjLimpo && (cnpjLimpo.length !== 14 || !validaCNPJ(cnpjLimpo)) ? 'CNPJ inválido. Confira os 14 caracteres ou deixe em branco.' : null;
  const erroTelefone = telefone.trim() ? validarCelular(telefone) : null;

  async function salvar() {
    if (erroCnpj || erroTelefone) return;
    setErro(null); setSalvando(true);
    try {
      await api('/me', { metodo: 'PATCH', corpo: { profissao, nomeEmpresa, sobre, cnpj: cnpjLimpo, telefone: telefone.trim() ? telefone : null } });
      router.back();
    } catch (e) { if (!(await tratarErroDeAcesso(e))) setErro(e.message); } finally { setSalvando(false); }
  }

  return (
    <Tela compacto titulo="Meu perfil" subtitulo="O que aparece para quem vê seus anúncios">
      <Botao tipo="link" titulo="Voltar" aoTocar={() => router.back()} />
      {carregado && (<>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, padding: 14, borderRadius: 20, backgroundColor: cor.folha, borderWidth: 1, borderColor: cor.borda }}>
          <Avatar logo={logo} iniciais={String(nomeEmpresa || nomePessoa).trim().split(/\s+/).slice(0, 2).map((x) => x[0]?.toUpperCase()).join('')} tamanho={80} nome={nomeEmpresa || nomePessoa} />
          <View style={{ flex: 1, gap: 6 }}>
            <Text style={{ fontFamily: fonte.forte, fontSize: 14, color: cor.texto }}>Logo ou foto da sua empresa</Text>
            <Botao tipo="contorno" titulo={logo ? 'Trocar logo' : 'Enviar logo'} aoTocar={trocarLogo} carregando={enviandoFoto} />
            {logo ? <Botao tipo="link" titulo="Remover logo" aoTocar={tirarLogo} /> : null}
          </View>
        </View>
        <Campo rotulo="Nome da empresa (opcional)" placeholder="Ex.: Transportes Silva Ltda" value={nomeEmpresa} onChangeText={setNomeEmpresa} maxLength={60} />
        <Texto suave>Se preencher, é o nome que aparece nos seus anúncios no lugar do seu nome.</Texto>
        <Campo rotulo="Apresentação (opcional)" placeholder="Conte em poucas linhas quem é a sua empresa: tempo de estrada, frota, regiões atendidas." value={sobre} onChangeText={setSobre} multiline maxLength={600} style={{ minHeight: 100, textAlignVertical: 'top' }} />
        <Text style={{ fontFamily: fonte.forte, fontSize: 14, color: cor.texto }}>Fotos da empresa (até 8)</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {fotos.map((f) => (
            <View key={f.id}>
              <Image source={{ uri: urlCompleta(f.url) }} style={{ width: 96, height: 72, borderRadius: 12, backgroundColor: cor.verdeClaro }} accessibilityLabel="Foto da empresa" />
              <Pressable onPress={() => tirarFoto(f.id)} accessibilityRole="button" accessibilityLabel="Remover foto" style={{ position: 'absolute', top: -6, right: -6, width: 28, height: 28, borderRadius: 14, backgroundColor: cor.erro, alignItems: 'center', justifyContent: 'center' }}><Text style={{ color: '#FFFFFF', fontSize: 14 }}>✕</Text></Pressable>
            </View>
          ))}
          {fotos.length < 8 && <Pressable onPress={novaFoto} accessibilityRole="button" accessibilityLabel="Adicionar foto" style={{ width: 96, height: 72, borderRadius: 12, borderWidth: 1.5, borderStyle: 'dashed', borderColor: cor.dourado, alignItems: 'center', justifyContent: 'center' }}><Text style={{ fontFamily: fonte.forte, fontSize: 12, color: cor.dourado }}>+ Foto</Text></Pressable>}
        </View>
        <Texto suave style={{ fontSize: 12 }}>Mostre a frota, o galpão, as máquinas e a equipe: quem vê o seu perfil confia mais.</Texto>
        <Campo rotulo="Ocupação (opcional)" placeholder="Ex.: Transportadora, Produtor rural" value={profissao} onChangeText={setProfissao} maxLength={40} />
        <Texto suave>Aparece ao lado do seu nome: "Marta Silva — Transportadora — Nova Xavantina-MT".</Texto>
        <Campo rotulo="CNPJ (opcional)" placeholder="00.000.000/0000-00" value={cnpj} onChangeText={setCnpj} autoCapitalize="characters" erro={erroCnpj} />
        <Campo rotulo="Telefone de contato (opcional)" placeholder="(66) 99999-9999" keyboardType="phone-pad" value={telefone} onChangeText={(v) => setTelefone(formatarCelular(v))} erro={erroTelefone} />
        <Texto suave>Seu CPF e seus documentos nunca aparecem para outras pessoas.</Texto>
        {erro && <Mensagem>{erro}</Mensagem>}
        <Botao titulo="Salvar" carregando={salvando} desligado={Boolean(erroCnpj || erroTelefone)} aoTocar={salvar} />
        <Texto suave style={{ fontSize: 13, marginTop: 8 }}>Número de WhatsApp (é com ele que você entra no app)</Texto>
        {etapa === 'inicio' && (<>
          <Campo rotulo="Novo número" placeholder="(66) 99999-9999" keyboardType="phone-pad" value={novo} onChangeText={(v) => setNovo(formatarCelular(v))} erro={erroNovo} />
          {erroNumero && <Mensagem>{erroNumero}</Mensagem>}
          <Botao tipo="contorno" titulo="Enviar código para o número novo" aoTocar={pedirCodigo} carregando={trocando} desligado={!novo.trim() || Boolean(erroNovo)} />
          <Texto suave style={{ fontSize: 12 }}>Mandamos um código para o número novo. Só depois de confirmar ele passa a valer e os outros aparelhos saem da sua conta.</Texto>
        </>)}
        {etapa === 'codigo' && (<>
          <Campo rotulo={`Código enviado para ${novo}`} keyboardType="number-pad" maxLength={6} value={codigo} onChangeText={(v) => setCodigo(v.replace(/\D/g, ''))} />
          {erroNumero && <Mensagem>{erroNumero}</Mensagem>}
          <Botao titulo="Confirmar e trocar o número" aoTocar={confirmarNumero} carregando={trocando} desligado={codigo.length < 6} />
          <Botao tipo="link" titulo="Voltar" aoTocar={() => { setEtapa('inicio'); setCodigo(''); }} />
        </>)}
        {etapa === 'pronto' && <Mensagem tipo="ok">Número trocado! Use o número novo da próxima vez que entrar.</Mensagem>}
      </>)}
      {!carregado && erro && <Mensagem>{erro}</Mensagem>}
    </Tela>
  );
}
