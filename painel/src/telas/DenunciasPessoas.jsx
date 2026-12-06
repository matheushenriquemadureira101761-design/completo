import { useEffect, useState } from 'react';
import { api, dataHoraBR } from '../api.js';
import { Cabecalho, Estado, useLista } from './comum.jsx';
import { prazo, PRAZO_H } from './Denuncias.jsx';

const QUEM = { denunciante: 'Quem denunciou', denunciado: 'Quem foi denunciado', sistema: 'Aviso do app' };

function DenunciaDePessoa({ d, agora, aoResolver, aoAbrirUsuario }) {
  const [salvando, setSalvando] = useState(null);
  const [erro, setErro] = useState(null);
  const p = prazo(d.em, agora);

  async function resolver(corpo, pergunta, rotulo) {
    if (pergunta && !window.confirm(pergunta)) return;
    setSalvando(rotulo); setErro(null);
    try { await api(`/denuncias-pessoas/${d.id}/resolver`, { metodo: 'POST', corpo }); aoResolver(); } catch (e) { setErro(e.message); setSalvando(null); }
  }

  return (
    <article className={`denuncia ${p.nivel}`} aria-labelledby={`dp${d.id}`}>
      <div className="prazo" role="img" aria-label={p.texto}>
        <div className="prazo-barra" style={{ width: `${p.fracao * 100}%` }} />
      </div>
      <div className="denuncia-topo">
        <h2 id={`dp${d.id}`}>{d.denunciado}</h2>
        <span className="prazo-texto">{p.texto}</span>
      </div>
      <p className="denuncia-quem">
        Denunciado(a) por {d.denunciante} em {dataHoraBR(d.em)}.{' '}
        <button type="button" className="link" onClick={() => aoAbrirUsuario(d.denunciadoId)}>Ver a conta de {d.denunciado}</button>
        {d.contaSuspensa ? ' (conta já suspensa)' : ''}
      </p>
      <p className="denuncia-motivos">{d.motivo}</p>
      {d.detalhe && <ul className="denuncia-detalhes"><li>“{d.detalhe}”</li></ul>}
      {d.trecho.length > 0 && (
        <details>
          <summary>Ver as últimas mensagens da conversa ({d.trecho.length})</summary>
          <ul className="denuncia-detalhes">
            {d.trecho.map((m, i) => <li key={i}><strong>{QUEM[m.quem]}:</strong> {m.texto} <small>({dataHoraBR(m.em)})</small></li>)}
          </ul>
        </details>
      )}
      {erro && <p className="aviso erro" role="alert">{erro}</p>}
      <div className="acoes">
        <button type="button" className="botao leve" disabled={!!salvando} onClick={() => resolver({ decisao: 'improcedente' }, null, 'manter')}>
          {salvando === 'manter' ? 'Salvando…' : 'Sem problema: arquivar'}
        </button>
        <button type="button" className="botao perigo forte" disabled={!!salvando} onClick={() => resolver({ decisao: 'procedente', acao: 'suspender_usuario' }, `Suspender a conta de ${d.denunciado}? A pessoa sai do app e os anúncios dela saem do ar.`, 'suspender')}>
          {salvando === 'suspender' ? 'Suspendendo…' : 'Suspender a conta'}
        </button>
      </div>
    </article>
  );
}

export default function DenunciasPessoas({ aoMudar, aoAbrirUsuario }) {
  const { dados, erro, carregando, carregar } = useLista('/denuncias-pessoas');
  const [agora, setAgora] = useState(Date.now());
  useEffect(() => { const t = setInterval(() => setAgora(Date.now()), 60000); return () => clearInterval(t); }, []);
  const lista = dados?.itens ?? [];

  return (
    <section>
      <Cabecalho titulo="Denúncias de pessoas">
        <button type="button" className="botao leve" onClick={() => { carregar(); aoMudar(); }}>Atualizar</button>
      </Cabecalho>
      <p className="explica">Pessoas denunciadas por quem conversou com elas no chat (ofensa, golpe, assédio). O app promete analisar em até {PRAZO_H} horas. Você só vê as últimas mensagens da conversa denunciada, nada além disso.</p>
      <Estado erro={erro} carregando={carregando && !dados} vazio={dados && !lista.length ? 'Nenhuma denúncia de pessoa esperando análise.' : null} aoTentar={carregar} />
      <div className="fila">
        {lista.map((d) => <DenunciaDePessoa key={d.id} d={d} agora={agora} aoResolver={() => { carregar(); aoMudar(); }} aoAbrirUsuario={aoAbrirUsuario} />)}
      </div>
    </section>
  );
}
