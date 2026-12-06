import { useCallback, useEffect, useState } from 'react';
import { api } from '../api.js';
import { Cabecalho, Estado } from './comum.jsx';

function Sim({ valor, aoMudar, rotulo, ajuda }) {
  return (
    <div style={{ padding: '10px 0', borderBottom: '1px solid #e3e3dc' }}>
      <label style={{ display: 'flex', gap: 10, alignItems: 'center', fontWeight: 600 }}>
        <input type="checkbox" checked={valor} onChange={(e) => aoMudar(e.target.checked)} style={{ width: 20, height: 20 }} />{rotulo}
      </label>
      {ajuda && <p className="explica" style={{ margin: '4px 0 0 30px' }}><small>{ajuda}</small></p>}
    </div>
  );
}
function Numero({ valor, aoMudar, rotulo, ajuda, min, max }) {
  return (
    <div style={{ padding: '10px 0', borderBottom: '1px solid #e3e3dc' }}>
      <label style={{ display: 'flex', gap: 10, alignItems: 'center', fontWeight: 600 }}>
        <input type="number" min={min} max={max} value={valor} onChange={(e) => aoMudar(e.target.value === '' ? '' : Number(e.target.value))} style={{ width: 80, minHeight: 36, padding: '4px 8px' }} />{rotulo}
      </label>
      {ajuda && <p className="explica" style={{ margin: '4px 0 0' }}><small>{ajuda}</small></p>}
    </div>
  );
}

/** Regras de plano e de entrada: quantos dias de teste, limites do Gratuito, promoção, pausa de cadastros. Valem na hora. */
export default function Regras() {
  const [d, setD] = useState(null);
  const [erro, setErro] = useState(null);
  const [r, setR] = useState(null);
  const [msg, setMsg] = useState(null);
  const [salvando, setSalvando] = useState(false);

  const carregar = useCallback(async () => {
    setErro(null);
    try { const x = await api('/regras'); setD(x); setR({ ...x.atual, basicoParaTodosAte: x.atual.basicoParaTodosAte ?? '' }); } catch (e) { setErro(e.message); }
  }, []);
  useEffect(() => { carregar(); }, [carregar]);

  if (erro || !d || !r) return <section><Cabecalho titulo="Planos e regras" /><Estado erro={erro} carregando={!erro} aoTentar={carregar} /></section>;

  const aplicar = (x) => { setD(x); setR({ ...x.atual, basicoParaTodosAte: x.atual.basicoParaTodosAte ?? '' }); };
  const mudou = JSON.stringify({ ...r, basicoParaTodosAte: r.basicoParaTodosAte || null }) !== JSON.stringify(d.atual);
  const set = (k) => (v) => setR((x) => ({ ...x, [k]: v }));

  async function salvar() {
    setSalvando(true); setMsg(null);
    try { aplicar(await api('/regras', { metodo: 'POST', corpo: { ...r, basicoParaTodosAte: r.basicoParaTodosAte || null } })); setMsg('Salvo. Já vale para todo mundo.'); }
    catch (e) { setMsg(e.message); } finally { setSalvando(false); }
  }
  async function restaurar() {
    if (!window.confirm('Voltar todas as regras para as decisões de fábrica (7 dias de teste, limites 3 e 3, tudo aberto)?')) return;
    try { aplicar(await api('/regras/restaurar', { metodo: 'POST' })); setMsg('Voltou ao padrão.'); } catch (e) { setMsg(e.message); }
  }

  return (
    <section>
      <Cabecalho titulo="Planos e regras">
        <button type="button" className="botao leve" onClick={restaurar}>Voltar ao padrão</button>{' '}
        <button type="button" className="botao principal" onClick={salvar} disabled={!mudou || salvando}>{salvando ? 'Salvando…' : 'Salvar'}</button>
      </Cabecalho>
      <p className="explica">Mude aqui as regras de entrada e dos planos. Vale na hora, sem atualização do app. O preço do Básico e do Pró é o das lojas (Google Play e App Store) e não muda por aqui.</p>
      {msg && <p role="status" className="aviso">{msg}</p>}

      <h3>Entrada e teste grátis</h3>
      <Sim valor={r.cadastroAberto} aoMudar={set('cadastroAberto')} rotulo="Cadastros novos abertos"
        ajuda="Desmarque para pausar só os cadastros NOVOS (por exemplo, para segurar a entrada de gente). Quem já tem conta continua entrando." />
      <Numero valor={r.testeDias} aoMudar={set('testeDias')} min={0} max={60} rotulo="dias de teste grátis para quem se cadastra"
        ajuda="0 = sem teste: a pessoa já entra no Gratuito. Vale para os cadastros novos; quem já está no teste não muda." />
      <Sim valor={r.testeLiberaBasico} aoMudar={set('testeLiberaBasico')} rotulo="No teste vale o Básico"
        ajuda="Marcado: durante o teste a pessoa tem WhatsApp, GPS, calculadora e sem limite. Desmarcado: no teste só vale o Gratuito." />

      <h3 style={{ marginTop: 22 }}>Plano Gratuito (para sempre)</h3>
      <Numero valor={r.limiteOfertas} aoMudar={set('limiteOfertas')} min={1} max={100} rotulo="ofertas ativas (fretes, máquinas e serviços)" />
      <Numero valor={r.limitePedidos} aoMudar={set('limitePedidos')} min={1} max={100} rotulo="pedidos ativos (transporte, cargas abertas e “Preciso de…”)" />
      <Sim valor={r.midiaNoGratuito} aoMudar={set('midiaNoGratuito')} rotulo="Foto e voz no chat do Gratuito"
        ajuda="Não dá para barrar número de telefone dentro de foto ou áudio. Desmarcado: só o Básico em diante envia foto e voz." />

      <h3 style={{ marginTop: 22 }}>Promoção</h3>
      <div style={{ padding: '10px 0' }}>
        <label style={{ display: 'flex', gap: 10, alignItems: 'center', fontWeight: 600 }}>
          <input type="date" value={r.basicoParaTodosAte} onChange={(e) => set('basicoParaTodosAte')(e.target.value)} style={{ minHeight: 36, padding: '4px 8px' }} />Básico para todos até esta data
        </label>
        <p className="explica" style={{ margin: '4px 0 0' }}><small>Deixe em branco para não ter promoção. Até a data, todo mundo usa as vantagens do Básico, sem pagar. Depois, volta ao que cada um tem.</small></p>
      </div>

      <h3 style={{ marginTop: 22 }}>Dar plano a uma pessoa</h3>
      <p className="explica">Abra a pessoa em <strong>Usuários</strong>: lá você libera o Plano Básico ou o Pró de cortesia até uma data.</p>
    </section>
  );
}
