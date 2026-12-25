import { Tabs } from 'expo-router';
import { Camera, History, BookOpen, Settings } from 'lucide-react-native';
import { StyleSheet } from 'react-native';
import { AppErrorBoundary } from '../../components/AppErrorBoundary';

export default function TabLayout() {
  console.log('[TabLayout] ========== TAB LAYOUT RENDER ==========');
  console.log('[TabLayout] Rendering tab layout with initialRouteName: new-dose');

  return (
    <AppErrorBoundary>
      <Tabs
        initialRouteName="new-dose"
        screenOptions={{
          lazy: true,
          tabBarStyle: styles.tabBar,
          tabBarActiveTintColor: '#005DBF',
          tabBarInactiveTintColor: '#62626D',
          headerShown: false,
        }}
      >
      {/* <Tabs.Screen
        name="index"
        options={{
          title: 'Home',
          tabBarIcon: ({ color, size }) => <Home size={size} color={color} />,
        }}
      /> */}
      <Tabs.Screen
        name="new-dose"
        options={{
          title: 'Home',
          tabBarIcon: ({ color, size }) => <Camera size={size} color={color} />,
        }}
      />
      <Tabs.Screen
        name="reference"
        options={{
          title: 'Reference',
          tabBarIcon: ({ color, size }) => <BookOpen size={size} color={color} />,
        }}
      />
      <Tabs.Screen
        name="logs"
        options={{
          title: 'Log',
          tabBarIcon: ({ color, size }) => <History size={size} color={color} />,
        }}
      />
      <Tabs.Screen
        name="settings"
        options={{
          title: 'Settings',
          tabBarIcon: ({ color, size }) => <Settings size={size} color={color} />,
        }}
      />
      </Tabs>
    </AppErrorBoundary>
  );
}

const styles = StyleSheet.create({
  tabBar: {
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderTopColor: '#E5E5EA',
    height: 49, // Reduced from default (~84px) to make more room for content
  },
});
