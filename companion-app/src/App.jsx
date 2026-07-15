import { useState } from 'react'
import { LiveScreen } from './components/LiveScreen'
import { Onboarding } from './components/Onboarding'
import { useLiveView } from './state/useLiveView'

function App() {
  const [paired, setPaired] = useState(false)
  const viewState = useLiveView(paired)

  if (!paired) {
    return <Onboarding onConnect={() => setPaired(true)} />
  }

  return <LiveScreen viewState={viewState} />
}

export default App
