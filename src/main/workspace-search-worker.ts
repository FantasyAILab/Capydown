import { parentPort, workerData } from 'node:worker_threads'
import { searchWorkspace } from './workspace-search'

searchWorkspace(workerData.root, workerData.query).then(
  result => parentPort!.postMessage(result),
  () => process.exit(1),
)
