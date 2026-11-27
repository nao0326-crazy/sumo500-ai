import { setupCounter } from './counter.js'

const counter = setupCounter(document.getElementById('counter'))
document.getElementById('version').textContent = 'SUMO 500 v2.0.0'