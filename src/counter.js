export function setupCounter(element) {
  let counter = 0
  const setCounter = (value) => {
    counter = value
    element.innerHTML = `count: ${counter}`
  }
  const increment = () => setCounter(counter + 1)
  const decrement = () => setCounter(counter - 1)
  const reset = () => setCounter(0)
  element.addEventListener('click', increment)
  return { setCounter, increment, decrement, reset }
}