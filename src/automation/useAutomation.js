import { useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { adapter, notifications, prepare } from './native';
const { namespace, payload, reconcile, schedule } = require('./rules');

export function useAutomation(user, ready, onOpen, onSnooze, training = []) {
  const [status, setStatus] = useState('checking');
  const current = useRef(null);
  const queue = useRef(Promise.resolve());
  current.current = { user, onOpen, onSnooze, training };
  function refresh() {
    queue.current = queue.current.catch(() => {}).then(async () => {
      const api = notifications();
      if (!api) return setStatus('unavailable');
      try {
        const permission = await api.getPermissionsAsync();
        if (permission.granted) await prepare(api);
        await reconcile(adapter(api), permission.granted ? schedule(current.current.user, Date.now(),current.current.training) : []);
        const delivered = await api.getPresentedNotificationsAsync();
        for (const item of delivered) {
          const data = item.request.content.data;
          if (data?.namespace === namespace && (data.profile !== current.current.user?.id || !permission.granted)) {
            await api.dismissNotificationAsync(item.request.identifier);
          }
        }
        setStatus(permission.granted ? 'enabled' : 'permission');
      } catch {
        setStatus('error');
      }
    });
  }

  async function enable() {
    const api = notifications();
    if (!api) return setStatus('unavailable');
    try {
      await prepare(api);
      await api.requestPermissionsAsync();
      refresh();
    } catch {
      setStatus('error');
    }
  }

  const session = user?.active;
  const desired = JSON.stringify(schedule(user, Date.now(),training));
  useEffect(() => { if (ready) refresh(); }, [ready, user?.id, desired, session?.id]);
  useEffect(()=>{
    const profile = user?.id;
    return ()=>{
      queue.current = queue.current.catch(()=>{}).then(async()=>{
        const api = notifications();
        if (!profile || !api) return;
        for (const item of await api.getAllScheduledNotificationsAsync()) {
          const data = item.content.data;
          if (data?.namespace===namespace&&data.kind==='training'&&data.profile===profile) await api.cancelScheduledNotificationAsync(item.identifier);
        }
        for (const item of await api.getPresentedNotificationsAsync()) {
          const data = item.request.content.data;
          if (data?.namespace===namespace&&data.kind==='training'&&data.profile===profile) await api.dismissNotificationAsync(item.request.identifier);
        }
      }).catch(()=>{});
    };
  },[user?.id]);
  useEffect(() => {
    if (!ready) return;
    const listener = AppState.addEventListener('change', state => { if (state === 'active') refresh(); });
    const api = notifications();
    function respond(response) {
      if (!response) return;
      const { user, onOpen, onSnooze } = current.current;
      const action = payload(response.notification.request.content.data, user?.id);
      api.clearLastNotificationResponse();
      if (!action) return;
      if (response.actionIdentifier === 'formfit-snooze' && action.kind !== 'rest') onSnooze(action.kind);
      if (response.actionIdentifier === api.DEFAULT_ACTION_IDENTIFIER) onOpen(action.route);
    }
    let subscription;
    try {
      subscription = api?.addNotificationResponseReceivedListener(respond);
      respond(api?.getLastNotificationResponse());
    } catch {
      setStatus('error');
    }
    return () => { listener.remove(); subscription?.remove(); };
  }, [ready]);
  return { status, enable, refresh };
}
