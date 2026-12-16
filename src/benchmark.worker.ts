import { evaluate } from './demo'
self.onmessage = (e) => self.postMessage(evaluate(e.data))
