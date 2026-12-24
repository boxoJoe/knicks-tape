// The live wire on the inner display sideways: across the whole screen, or beside
// the day at a glance. One choice for every app with a wire, kept on this device.
import { useShared } from '../lib/storage'

/** true: the wire sits beside the side pane. false (the default): it uses the full width until a story is opened. */
export const useWireBeside = () => useShared<boolean>('device.wireBeside', false)

export function WireViewButton() {
  const [beside, setBeside] = useWireBeside()
  return (
    <button className="wire-view" onClick={() => setBeside(!beside)}>
      {beside ? 'Widescreen' : 'Show side panel'}
    </button>
  )
}
