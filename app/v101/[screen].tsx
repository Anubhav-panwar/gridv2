import { router, useLocalSearchParams, type Href } from 'expo-router';
import { useAuthStore } from '../../src/auth/store';
import NativeScreens from '../../src/design/NativeScreens';
import { useV101Store } from '../../src/v101/store';
import catalog from '../../src/design/catalog.json';
import modules from '../../src/design/modules.json';

// This route contains example data only. Session checks stay in the workspace.
export default function ScreenRoute() {
  const { screen } = useLocalSearchParams<{ screen: string }>();
  const user = useAuthStore(s => s.user);
  const id = Number(screen);
  const valid = Number.isInteger(id) && id >= 0 && id < modules.length;
  const exit = () => router.canGoBack() ? router.back() : router.replace('/');
  function openModule(index: number) {
    const { leads, tasks } = useV101Store.getState();
    const title = catalog[index].title;
    const leadId = index >= 25 && index <= 37 ? 'L-0421' : title.split(' · ')[0];
    const lead = leads.find(l => l.id === leadId);
    if (lead) {
      if (index === 36 || index === 37) {
        router.replace({pathname:'/(app)/leads/estimate',params:{id:lead.id,share:index===37?'1':'0'}});
        return;
      }
      const segment = lead.seg === 'ind' ? 'industrial' : lead.seg;
      router.replace(('/(app)/leads/'+segment+'/'+encodeURIComponent(lead.id)) as Href);
      return;
    }
    const task = tasks.find(t => t.t === title);
    if (task) {
      router.replace({pathname:'/(app)/task-detail',params:{id:task.id}});
      return;
    }
    router.replace(('/(app)/'+modules[index]) as Href);
  }
  return <NativeScreens key={screen} start={valid ? id : 0} showList={!valid} exit={exit}
    openModule={user ? openModule : undefined} />;
}
