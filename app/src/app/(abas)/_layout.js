import { Tabs } from 'expo-router/js-tabs';
import { View } from 'react-native';
import { Icone } from '../../componentes/icones';
import { cor, fonte } from '../../tema';

const ABAS = [
  ['inicio', 'Início'], ['buscar', 'Buscar'], ['pedidos', 'Pedidos'], ['anunciar', 'Anunciar'], ['conta', 'Conta'],
];

export default function LayoutAbas() {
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
        <Tabs.Screen key={nome} name={nome} options={{ title: titulo, tabBarIcon: ({ color, focused }) => <View style={{ width: 52, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center', backgroundColor: focused ? cor.verdeClaro : 'transparent' }}><Icone nome={nome} cor={color} t={21} /></View> }} />
      ))}
    </Tabs>
  );
}
