import { useCallback, useEffect, useMemo, useState } from 'react';
import { api } from '../api.js';
import { Cabecalho, Estado } from './comum.jsx';

const sem = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

/** Textos do app: a equipe procura uma frase, escreve a nova e salva. O app troca na próxima abertura, sem loja. */
export default function Textos() {
  const [d, setD] = useState(null);
  const [erro, setErro] = useState(null);
  const [trocas, setTrocas] = useState({});
  const [busca, setBusca] = useState('');
  const [msg, setMsg] = useState(null);
  const [salvando, setSalvando] = useState(false);
  const [livre, setLivre] = useState({ de: '', para: '' });

  const carregar = useCallback(async () => {
    setErro(null);
    try { const r = await api('/textos'); setD(r); setTrocas(r.trocas); } catch (e) { setErro(e.message); }
  }, []);
  useEffect(() => { carregar(); }, [carregar]);

  const achados = useMemo(() => {
    if (!d) return [];
    const q = sem(busca.trim());
    if (q.length < 2) return [];
    return d.catalogo.filter((t) => sem(t.texto).includes(q)).slice(0, 60);
  }, [d, busca]);

  if (erro || !d) return <section><Cabecalho titulo="Textos do app" /><Estado erro={erro} carregando={!erro} aoTentar={carregar} /></section>;

  const mudou = JSON.stringify(trocas) !== JSON.stringify(d.trocas);
  const definir = (de, para) => setTrocas((t) => { const n = { ...t }; if (para === '') delete n[de]; else n[de] = para; return n; });
  const remover = (de) => setTrocas((t) => { const n = { ...t }; delete n[de]; return n; });

  async function salvar() {
    setSalvando(true); setMsg(null);
    try { const r = await api('/textos', { metodo: 'POST', corpo: { trocas } }); setD({ ...d, trocas: r.trocas }); setTrocas(r.trocas); setMsg('Salvo. O app mostra os textos novos na próxima vez que alguém abrir.'); }
    catch (e) { setMsg(e.message); } finally { setSalvando(false); }
  }
  function adicionarLivre() {
    const de = livre.de.trim(); const para = livre.para.trim();
    if (!de || !para) { setMsg('Preencha o texto atual e o texto novo.'); return; }
    definir(de, para); setLivre({ de: '', para: '' }); setMsg(null);
  }

  const linha = (de, rotuloTelas) => (
    <div key={de} style={{ display: 'grid', gap: 6, padding: '10px 0', borderBottom: '1px solid #e3e3dc' }}>
      <div><strong>{de}</strong>{rotuloTelas && <small style={{ color: '#777' }}> — {rotuloTelas}</small>}</div>
      <div style={{ display: 'flex', gap: 8 }}>
        <input type="text" value={trocas[de] ?? ''} placeholder="Escreva o texto novo (vazio = original)" maxLength={400}
          onChange={(e) => definir(de, e.target.value)} style={{ flex: 1, minHeight: 36, padding: '4px 8px' }} aria-label={`Texto novo para: ${de}`} />
        {trocas[de] !== undefined && <button type="button" className="botao leve" onClick={() => remover(de)}>Voltar ao original</button>}
      </div>
    </div>
  );

  const trocados = Object.keys(trocas);
  return (
    <section>
      <Cabecalho titulo="Textos do app">
        <button type="button" className="botao principal" onClick={salvar} disabled={!mudou || salvando}>{salvando ? 'Salvando…' : 'Salvar'}</button>
      </Cabecalho>
      <p className="explica">Procure a frase que aparece no app, escreva a nova e salve. Vale na próxima vez que alguém abrir o app, sem atualização na loja.
        A frase precisa ser igual à original, letra por letra. Frases que levam nome, número ou data no meio (como "Olá, João") não dá para trocar por aqui.</p>
      {msg && <p role="status" className="aviso">{msg}</p>}

      <h3>Buscar uma frase</h3>
      <input type="search" value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Digite parte da frase (ex.: planos, anunciar, alerta)…"
        style={{ width: '100%', maxWidth: 520, minHeight: 40, padding: '4px 10px' }} aria-label="Buscar frase do app" />
      {busca.trim().length >= 2 && <p className="explica"><small>{achados.length === 60 ? 'Mostrando as 60 primeiras. Escreva mais letras para afinar.' : `${achados.length} encontrada(s).`}</small></p>}
      <div>{achados.map((t) => linha(t.texto, t.telas.join(', ')))}</div>

      <h3 style={{ marginTop: 24 }}>Já trocados ({trocados.length})</h3>
      {!trocados.length && <p className="explica">Nenhum texto trocado: o app usa as frases originais.</p>}
      <div>{trocados.map((de) => linha(de))}</div>

      <h3 style={{ marginTop: 24 }}>Não achou na lista?</h3>
      <p className="explica"><small>Copie a frase exatamente como aparece no app e escreva a nova.</small></p>
      <div style={{ display: 'grid', gap: 8, maxWidth: 560 }}>
        <input type="text" value={livre.de} onChange={(e) => setLivre({ ...livre, de: e.target.value })} placeholder="Texto atual no app" style={{ minHeight: 36, padding: '4px 8px' }} aria-label="Texto atual no app" />
        <input type="text" value={livre.para} onChange={(e) => setLivre({ ...livre, para: e.target.value })} placeholder="Texto novo" style={{ minHeight: 36, padding: '4px 8px' }} aria-label="Texto novo" />
        <div><button type="button" className="botao leve" onClick={adicionarLivre}>Adicionar à lista</button></div>
      </div>
    </section>
  );
}
