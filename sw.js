<CodeBlock language="javascript" editable>
const CACHE_NAME = "tubnexa-shell-v2";
const APP_SHELL = [
"./",
"./index.html",
"./style.css",
"./script.js",
"./manifest.webmanifest",
"./icon-192.png",
"./icon-512.png"
];
// Install: cache the main app files
self.addEventListener("install", event => {
event.waitUntil(
caches.open(CACHE_NAME).then(cache => {
return cache.addAll(APP_SHELL);
})
);
self.skipWaiting();
});
// Activate: remove old cache
self.addEventListener("activate", event => {
event.waitUntil(
caches.keys().then(keys =>
Promise.all(
keys
.filter(key => key !== CACHE_NAME)
.map(key => caches.delete(key))
)
).then(() => self.clients.claim())
);
});
if (
request.method !== "GET" ||
url.origin !== self.location.origin
) {
return;
}
event.respondWith(
fetch(request)
.then(response => {
if (response && response.ok) {
const copy = response.clone();
caches.open(CACHE_NAME).then(cache => {
cache.put(request, copy);
});
}
return response;
})
.catch(() => {
return caches.match(request).then(cached => {
return cached || caches.match("./index.html");
});
})
);
});
</CodeBlock>
