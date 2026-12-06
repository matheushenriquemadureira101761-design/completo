import { useCallback, useEffect, useState } from 'react';
import { api } from '../api.js';
import { Cabecalho, Estado } from './comum.jsx';

const NOME_COR = {
  fundo: 'Fundo das telas', folha: 'Cartões', campo: 'Campos de digitar', borda: 'Linhas e bordas', dourado: 'Cor dos botões', texto: 'Texto principal',
  textoSuave: 'Texto secundário', textoApagado: 'Texto apagado', ok: 'Certo (verde)', erro: 'Erro (vermelho)', aviso: 'Fundo de avisos',
  desligado: 'Botão desligado', desligadoTexto: 'Texto do botão desligado', verdeClaro: 'Fundo claro de destaque', verde: 'Verde de apoio',
  branco: 'Branco', ouro: 'Detalhes dourados', ouroClaro: 'Fundo dourado claro', ouroEscuro: 'Texto dourado escuro', verdeEscuro: 'Faixa escura do topo',
  verdeMedio: 'Verde médio',
};
const SERIFA = { classica: 'Georgia, serif', moderna: 'Arial Black, Arial, sans-serif', limpa: 'Arial, sans-serif', suave: 'Verdana, sans-serif' };

/** Mini celular: mostra como a tela inicial fica com as cores, a letra e o modelo escolhidos. */
function Previa({ cores, fonte, grade }) {
  const itens = [['Máquinas e implementos', 'Tratores e colheitadeiras'], ['Fretes e transporte', 'Cargas e caminhões'], ['Serviços especializados', 'Manutenção e assistência']];
  const titulo = { fontFamily: SERIFA[fonte], fontWeight: 700 };
  return (
    <div style={{ width: 250, border: '6px solid #222', borderRadius: 26, overflow: 'hidden', background: cores.fundo, font: '12px Arial, sans-serif', color: cores.texto }}>
      <div style={{ background: cores.verdeEscuro, color: '#fff', padding: '16px 14px 18px', borderBottomLeftRadius: 22, borderBottomRightRadius: 22 }}>
        <div style={{ ...titulo, fontSize: 16 }}>AGROVINC</div>
        <div style={{ opacity: 0.8, marginTop: 3 }}>Encontre o que o campo precisa</div>
      </div>
      <div style={{ padding: 12, display: 'grid', gap: 8, gridTemplateColumns: grade === 'blocos' ? '1fr 1fr' : '1fr' }}>
        {itens.map(([t, r]) => (
          <div key={t} style={{ background: cores.folha, border: `1px solid ${cores.borda}`, borderRadius: grade === 'lista' ? 6 : 12, padding: grade === 'blocos' ? 10 : '9px 10px', display: 'grid', gap: 6 }}>
            <div style={{ width: 24, height: 24, borderRadius: 7, background: cores.verdeClaro, color: cores.verde, display: 'grid', placeItems: 'center', fontWeight: 700 }}>•</div>
            <div><div style={{ ...titulo, fontSize: 12 }}>{t}</div>{grade !== 'lista' && <div style={{ color: cores.textoApagado, fontSize: 10, marginTop: 2 }}>{r}</div>}</div>
            {grade === 'cartoes' && (
              <div style={{ display: 'flex', gap: 6 }}>
                <span style={{ flex: 1, textAlign: 'center', background: cores.dourado, color: '#fff', borderRadius: 7, padding: '5px 0' }}>Encontrar</span>
                <span style={{ flex: 1, textAlign: 'center', border: `1px solid ${cores.borda}`, borderRadius: 7, padding: '5px 0' }}>Anunciar</span>
              </div>
            )}
          </div>
        ))}
        <div style={{ background: cores.ouroClaro, color: cores.ouroEscuro, borderRadius: 8, padding: '6px 8px', gridColumn: '1 / -1' }}>Teste do Básico · 5 dias</div>
        <div style={{ background: cores.dourado, color: '#fff', textAlign: 'center', borderRadius: 10, padding: '8px 0', gridColumn: '1 / -1', fontWeight: 700 }}>Botão principal</div>
      </div>
    </div>
  );
}

/** Aparência do app: a equipe escolhe paleta, letra e modelo de tela, e pode trocar cada cor. Vale no app na próxima vez que alguém abrir. */
export default function Aparencia() {
  const [d, setD] = useState(null);
  const [erro, setErro] = useState(null);
  const [esc, setEsc] = useState(null); // { paleta, fonte, grade, cores }
  const [msg, setMsg] = useState(null);
  const [salvando, setSalvando] = useState(false);

  const carregar = useCallback(async () => {
    setErro(null);
    try { const r = await api('/aparencia'); setD(r); setEsc({ ...r.atual, cores: { ...r.atual.cores } }); } catch (e) { setErro(e.message); }
  }, []);
  useEffect(() => { carregar(); }, [carregar]);

  if (erro || !d || !esc) return <section><Cabecalho titulo="Aparência do app" /><Estado erro={erro} carregando={!erro} aoTentar={carregar} /></section>;

  const paleta = d.catalogo.paletas.find((p) => p.id === esc.paleta);
  const cores = { ...paleta.cores, ...esc.cores };
  const mudou = JSON.stringify(esc) !== JSON.stringify(d.atual);

  const escolherPaleta = (id) => setEsc({ ...esc, paleta: id, cores: {} });
  const trocarCor = (k, v) => {
    const novas = { ...esc.cores };
    if (v.toUpperCase() === paleta.cores[k].toUpperCase()) delete novas[k]; else novas[k] = v;
    setEsc({ ...esc, cores: novas });
  };
  async function salvar() {
    setSalvando(true); setMsg(null);
    try { const r = await api('/aparencia', { metodo: 'POST', corpo: esc }); setD(r); setEsc({ ...r.atual, cores: { ...r.atual.cores } }); setMsg('Salvo. O app mostra a nova aparência na próxima vez que alguém abrir.'); }
    catch (e) { setMsg(e.message); } finally { setSalvando(false); }
  }
  async function restaurar() {
    if (!window.confirm('Voltar para a aparência original (Floresta Premium)?')) return;
    try { const r = await api('/aparencia/restaurar', { metodo: 'POST' }); setD(r); setEsc({ ...r.atual, cores: {} }); setMsg('Voltou para a aparência original.'); } catch (e) { setMsg(e.message); }
  }

  return (
    <section>
      <Cabecalho titulo="Aparência do app">
        <button type="button" className="botao leve" onClick={restaurar}>Voltar ao original</button>{' '}
        <button type="button" className="botao principal" onClick={salvar} disabled={!mudou || salvando}>{salvando ? 'Salvando…' : 'Salvar'}</button>
      </Cabecalho>
      <p className="explica">Escolha as cores, a letra e o modelo da tela inicial. Não precisa de atualização na loja: o app lê isto sozinho ao abrir. A prévia ao lado mostra como fica.</p>
      {msg && <p role="status" className="aviso">{msg}</p>}
      <div style={{ display: 'flex', gap: 28, flexWrap: 'wrap', alignItems: 'flex-start' }}>
        <div style={{ flex: '1 1 460px', minWidth: 300 }}>
          <h3>1. Paleta de cores</h3>
          <div style={{ display: 'grid', gap: 10, gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))' }}>
            {d.catalogo.paletas.map((p) => (
              <button type="button" key={p.id} onClick={() => escolherPaleta(p.id)} aria-pressed={esc.paleta === p.id}
                style={{ textAlign: 'left', padding: 12, borderRadius: 10, border: esc.paleta === p.id ? '2.5px solid #0F3D2E' : '1.5px solid #ccc', background: '#fff', cursor: 'pointer' }}>
                <div style={{ display: 'flex', height: 26, borderRadius: 6, overflow: 'hidden', marginBottom: 8 }}>
                  {['dourado', 'verde', 'ouro', 'verdeClaro', 'fundo'].map((k) => <span key={k} style={{ flex: 1, background: p.cores[k] }} />)}
                </div>
                <strong>{p.nome}</strong>{esc.paleta === p.id && ' ✓'}<br /><small>{p.resumo}</small>
              </button>
            ))}
          </div>

          <h3 style={{ marginTop: 22 }}>2. Letras</h3>
          <div style={{ display: 'grid', gap: 10, gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))' }}>
            {d.catalogo.fontes.map((f) => (
              <button type="button" key={f.id} onClick={() => setEsc({ ...esc, fonte: f.id })} aria-pressed={esc.fonte === f.id}
                style={{ textAlign: 'left', padding: 12, borderRadius: 10, border: esc.fonte === f.id ? '2.5px solid #0F3D2E' : '1.5px solid #ccc', background: '#fff', cursor: 'pointer' }}>
                <div style={{ fontFamily: SERIFA[f.id], fontWeight: 700, fontSize: 18 }}>Fretes e máquinas</div>
                <strong>{f.nome}</strong>{esc.fonte === f.id && ' ✓'}<br /><small>{f.resumo}</small>
              </button>
            ))}
          </div>
          <p className="explica"><small>A prévia usa letras parecidas; no app aparecem as letras de verdade.</small></p>

          <h3 style={{ marginTop: 22 }}>3. Modelo da tela inicial</h3>
          <div style={{ display: 'grid', gap: 10, gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))' }}>
            {d.catalogo.grades.map((g) => (
              <button type="button" key={g.id} onClick={() => setEsc({ ...esc, grade: g.id })} aria-pressed={esc.grade === g.id}
                style={{ textAlign: 'left', padding: 12, borderRadius: 10, border: esc.grade === g.id ? '2.5px solid #0F3D2E' : '1.5px solid #ccc', background: '#fff', cursor: 'pointer' }}>
                <strong>{g.nome}</strong>{esc.grade === g.id && ' ✓'}<br /><small>{g.resumo}</small>
              </button>
            ))}
          </div>

          <h3 style={{ marginTop: 22 }}>4. Ajustar cor por cor (opcional)</h3>
          <div style={{ display: 'grid', gap: 8, gridTemplateColumns: 'repeat(auto-fill, minmax(230px, 1fr))' }}>
            {d.catalogo.nomesDasCores.map((k) => (
              <label key={k} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <input type="color" value={cores[k]} onChange={(e) => trocarCor(k, e.target.value)} style={{ width: 40, height: 30, padding: 0, border: '1px solid #ccc' }} />
                <span>{NOME_COR[k] ?? k}{esc.cores[k] && <small> (mudada)</small>}</span>
              </label>
            ))}
          </div>
          <p className="explica"><small>Cuidado com o contraste: texto claro sobre fundo claro fica ruim de ler. Se errar, é só voltar ao original.</small></p>
        </div>
        <div style={{ position: 'sticky', top: 16 }}>
          <h3>Prévia</h3>
          <Previa cores={cores} fonte={esc.fonte} grade={esc.grade} />
        </div>
      </div>
    </section>
  );
}
