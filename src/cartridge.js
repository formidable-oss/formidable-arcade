// An embedded document can be isolated from the selector. The only outgoing
// message is a request to return, even when both documents have opaque origins.
const leave=event=>{
  event.preventDefault()
  window.parent.postMessage('formidable-arcade:home','*')
}
document.querySelector('#brand, .brand').addEventListener('click',leave)
window.addEventListener('keydown',event=>{
  if(event.altKey&&event.key==='Escape')leave(event)
})
