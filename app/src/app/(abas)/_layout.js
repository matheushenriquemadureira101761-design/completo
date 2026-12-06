import { useEffect, useState } from 'react';
import { Tabs } from 'expo-router/js-tabs';
import { View } from 'react-native';
import { api } from '../../servicos/api';
import { obterToken } from '../../servicos/sessao';
import { lerPerfilAtual, ouvirPerfilAtual, definirPerfilAtual } from '../../servicos/perfilAtual';
import { Icone } from '../../componentes/icones';
import { cor, fonte } from '../../tema';

const ABAS = [
  ['inicio', 'Início'], ['buscar', 'Buscar'], ['pedidos', 'Pedidos'], ['anunciar', 'Anunciar'], ['conta', 'Conta'],
];

export default function LayoutAbas() {
  // Para deixar o app simples: quem só precisa de serviço não vê "Anunciar"; quem só oferece não vê "Buscar". Visitante vê tudo.
  const [perfil, setPerfil] = useState(lerPerfilAtual());
  useEffect(() => {
    const sair = ouvirPerfilAtual(setPerfil);
    (async () => {
      if (!(await obterToken())) return;
      try { const r = await api('/me'); definirPerfilAtual({ oferece: Boolean(r?.usuario?.fornecedor), precisa: Boolean(r?.usuario?.contratante) }); } catch { /* sem rede: mostra tudo */ }
    })();
    return sair;
  }, []);
  const escondida = (nome) => Boolean(perfil) && ((nome === 'anunciar' && !perfil.oferece) || (nome === 'buscar' && !perfil.precisa));
  return (
    <Tabs screenOptions={{
      headerShown: false,
      tabBarActiveTintColor: cor.dourado,
      tabBarInactiveTintColor: '#7B857E',
      tabBarStyle: { backgroundColor: '#FFFFFF', borderTopColor: cor.borda, borderTopWidth: 1, minHeight: 68, paddingTop: 8, paddingBottom: 6, elevation: 12, shadowColor: cor.dourado, shadowOpacity: 0.08, shadowRadius: 12, shadowOffset: { width: 0, height: -4 } },
      tabBarLabelStyle: { fontFamily: fonte.forte, fontSize: 10.5, marginTop: 2 },
      sceneStyle: { backgroundColor: cor.fundo },
    }}>
      {ABAS.map(([nome, titulo]) => (
        <Tabs.Screen key={nome} name={nome} options={{ title: titulo, ...(escondida(nome) ? { href: null } : {}), tabBarIcon: ({ color, focused }) => <View style={{ width: 52, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center', backgroundColor: focused ? cor.verdeClaro : 'transparent' }}><Icone nome={nome} cor={color} t={21} /></View> }} />
      ))}
    </Tabs>
  );
}
