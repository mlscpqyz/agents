---
"agents": patch
---

`agents/vite` escapes characters above U+00FF in Worker chunks, so V8 no longer keeps a whole module's source as a two-byte string on the isolate heap.
