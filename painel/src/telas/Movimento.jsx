import { useState } from 'react';
import { api, dataHoraBR, diaBR } from '../api.js';
import { Cabecalho, Estado, Paginas, useLista } from './comum.jsx';

/** Botão que pede confirmação, chama a rota da equipe e recarrega a lista. */
function Acao({ rotulo, pergunta, caminho, aoFeito }) {
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState(null);
  async function ir() {
    if (!window.confirm(pergunta)) return;
    setSalvando(true); setErro(null);
    try { await api(caminho, { metodo: 'POST' }); aoFeito(); } catch (e) { setErro(e.message); setSalvando(false); }
  }
  return (<>
    <button type="button" className="botao perigo" disabled={salvando} onClick={ir}>{salvando ? 'Salvando…' : rotulo}</button>
    {erro && <span className="aviso erro" role="alert">{erro}</span>}
  </>);
}

const Rolagem = ({ children }) => <div className="tabela-rolagem"><table>{children}</table></div>;

export function Veiculos({ aoAbrirUsuario }) {
  const [pagina, setPagina] = useState(1);
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('');
  const { dados, erro, carregando, carregar } = useLista(`/veiculos?pagina=${pagina}&status=${status}&q=${encodeURIComponent(q)}`);
  return (
    <section>
      <Cabecalho titulo="Veículos">
        <input type="search" aria-label="Buscar veículo, dono ou cidade" placeholder="Buscar veículo, dono ou cidade" value={q} onChange={(e) => { setQ(e.target.value); setPagina(1); }} />
        <select aria-label="Situação" value={status} onChange={(e) => { setStatus(e.target.value); setPagina(1); }}>
          <option value="">Todos</option><option value="ativo">No ar</option><option value="pausado">Pausados</option>
        </select>
      </Cabecalho>
      <p className="explica">Pausar um veículo tira ele das buscas e das sugestões de retorno. O dono vê o aviso e pode reativar.</p>
      <Estado erro={erro} carregando={carregando && !dados} vazio={dados && !dados.itens.length ? 'Nenhum veículo encontrado.' : null} aoTentar={carregar} />
      {dados?.itens.length > 0 && (
        <Rolagem>
          <thead><tr><th>Veículo</th><th>Tipo</th><th>Segmento</th><th>Dono</th><th>Local</th><th>Anúncios</th><th>Situação</th><th></th></tr></thead>
          <tbody>
            {dados.itens.map((v) => (
              <tr key={v.id}>
                <td>{v.marcaModelo}{v.capacidadeKg ? ` · ${v.capacidadeKg.toLocaleString('pt-BR')} kg` : ''}</td><td>{v.tipo}</td><td>{v.segmentos}</td>
                <td><button type="button" className="link" onClick={() => aoAbrirUsuario(v.donoId)}>{v.dono}</button></td>
                <td>{v.local}</td><td className="num">{v.anuncios}</td><td>{v.status === 'ativo' ? 'No ar' : 'Pausado'}</td>
                <td>{v.status === 'ativo' && <Acao rotulo="Pausar" pergunta={`Pausar "${v.marcaModelo}"? Ele sai das buscas até o dono reativar.`} caminho={`/veiculos/${v.id}/pausar`} aoFeito={carregar} />}</td>
              </tr>
            ))}
          </tbody>
        </Rolagem>
      )}
      {dados && <Paginas {...dados} aoMudar={setPagina} />}
    </section>
  );
}

const ESTADOS = [['', 'Todos'], ['contratado', 'Contratados'], ['em_andamento', 'Em andamento'], ['aguardando_confirmacao', 'Aguardando confirmação'], ['concluido', 'Concluídos'], ['cancelado', 'Cancelados']];

export function Negocios({ aoAbrirUsuario }) {
  const [pagina, setPagina] = useState(1);
  const [estado, setEstado] = useState('');
  const { dados, erro, carregando, carregar } = useLista(`/negocios?pagina=${pagina}&estado=${estado}`);
  return (
    <section>
      <Cabecalho titulo="Negócios">
        <select aria-label="Estado do negócio" value={estado} onChange={(e) => { setEstado(e.target.value); setPagina(1); }}>
          {ESTADOS.map(([v, r]) => <option key={v} value={v}>{r}</option>)}
        </select>
        <button type="button" className="botao leve" onClick={carregar}>Atualizar</button>
      </Cabecalho>
      <p className="explica">Negócios fechados por pedido de orçamento ou por carga aberta. O painel não mostra a localização do motorista, só se ele compartilha.</p>
      <Estado erro={erro} carregando={carregando && !dados} vazio={dados && !dados.itens.length ? 'Nenhum negócio aqui.' : null} aoTentar={carregar} />
      {dados?.itens.length > 0 && (
        <Rolagem>
          <thead><tr><th>Negócio</th><th>Quem contratou</th><th>Prestador</th><th>Trecho</th><th>Valor</th><th>Data</th><th>Estado</th><th>GPS</th><th>Origem</th><th>Criado em</th></tr></thead>
          <tbody>
            {dados.itens.map((o) => (
              <tr key={o.id}>
                <td>{o.titulo}</td>
                <td>{o.contratanteId ? <button type="button" className="link" onClick={() => aoAbrirUsuario(o.contratanteId)}>{o.contratante}</button> : '—'}</td>
                <td>{o.prestadorId ? <button type="button" className="link" onClick={() => aoAbrirUsuario(o.prestadorId)}>{o.prestador}</button> : '—'}</td>
                <td>{o.trecho}</td><td className="num sem-quebra">{o.valor}</td><td className="sem-quebra">{o.dataServico ? diaBR(o.dataServico) : ''}</td>
                <td>{o.estado}</td><td>{o.gps ? 'Sim' : 'Não'}</td><td>{o.origem}</td><td className="sem-quebra">{dataHoraBR(o.criadoEm)}</td>
              </tr>
            ))}
          </tbody>
        </Rolagem>
      )}
      {dados && <Paginas {...dados} aoMudar={setPagina} />}
    </section>
  );
}

export function Estrada({ aoAbrirUsuario }) {
  const [pr, setPr] = useState(1);
  const [pc, setPc] = useState(1);
  const rotas = useLista(`/rotas?pagina=${pr}`);
  const cargas = useLista(`/cargas?pagina=${pc}`);
  return (
    <section>
      <Cabecalho titulo="Na Estrada e cargas abertas">
        <button type="button" className="botao leve" onClick={() => { rotas.carregar(); cargas.carregar(); }}>Atualizar</button>
      </Cabecalho>
      <p className="explica">Rotas e cargas somem sozinhas depois da data. A equipe pode cancelar uma publicação que viole os Termos de Uso.</p>

      <h2>Rotas no ar</h2>
      <Estado erro={rotas.erro} carregando={rotas.carregando && !rotas.dados} vazio={rotas.dados && !rotas.dados.itens.length ? 'Nenhuma rota no ar.' : null} aoTentar={rotas.carregar} />
      {rotas.dados?.itens.length > 0 && (
        <Rolagem>
          <thead><tr><th>Trecho</th><th>Saída</th><th>Desvio</th><th>Motorista</th><th>Veículo</th><th></th></tr></thead>
          <tbody>
            {rotas.dados.itens.map((r) => (
              <tr key={r.id}>
                <td>{r.trecho}</td><td className="sem-quebra">{diaBR(r.saida)}</td><td className="num">{r.desvioKm} km</td>
                <td><button type="button" className="link" onClick={() => aoAbrirUsuario(r.usuarioId)}>{r.nome}</button></td><td>{r.veiculo}</td>
                <td><Acao rotulo="Cancelar" pergunta={`Cancelar a rota ${r.trecho}?`} caminho={`/rotas/${r.id}/cancelar`} aoFeito={rotas.carregar} /></td>
              </tr>
            ))}
          </tbody>
        </Rolagem>
      )}
      {rotas.dados && <Paginas {...rotas.dados} aoMudar={setPr} />}

      <h2>Cargas abertas</h2>
      <Estado erro={cargas.erro} carregando={cargas.carregando && !cargas.dados} vazio={cargas.dados && !cargas.dados.itens.length ? 'Nenhuma carga aberta.' : null} aoTentar={cargas.carregar} />
      {cargas.dados?.itens.length > 0 && (
        <Rolagem>
          <thead><tr><th>Carga</th><th>Trecho</th><th>Data</th><th>Quem publicou</th><th>Ofertas</th><th></th></tr></thead>
          <tbody>
            {cargas.dados.itens.map((c) => (
              <tr key={c.id}>
                <td>{c.carga}{c.pesoKg ? ` · ${c.pesoKg.toLocaleString('pt-BR')} kg` : ''}</td><td>{c.trecho}</td><td className="sem-quebra">{diaBR(c.data)}</td>
                <td><button type="button" className="link" onClick={() => aoAbrirUsuario(c.usuarioId)}>{c.nome}</button></td><td className="num">{c.ofertas}</td>
                <td><Acao rotulo="Cancelar" pergunta={`Cancelar esta carga? As ofertas pendentes serão recusadas.`} caminho={`/cargas/${c.id}/cancelar`} aoFeito={cargas.carregar} /></td>
              </tr>
            ))}
          </tbody>
        </Rolagem>
      )}
      {cargas.dados && <Paginas {...cargas.dados} aoMudar={setPc} />}
    </section>
  );
}
