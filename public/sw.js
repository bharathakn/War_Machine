self.addEventListener("install",event=>{event.waitUntil(self.skipWaiting())});
self.addEventListener("activate",event=>{event.waitUntil(self.clients.claim())});
self.addEventListener("fetch",event=>{
 if(event.request.mode==="navigate")event.respondWith(fetch(event.request).catch(()=>new Response("<!doctype html><html lang=en><meta name=viewport content='width=device-width, initial-scale=1'><title>War Machine offline</title><main><h1>You are offline</h1><p>Reconnect to view your ledger or record an entry.</p><a href='/workspace'>Try again</a></main></html>",{headers:{"Content-Type":"text/html","Cache-Control":"no-store"}})));
});
self.addEventListener("push",event=>{event.waitUntil(self.registration.showNotification("War Machine",{body:"You have a ledger update.",icon:"/icons/app-192.png?v=2",data:{url:"/workspace?tab=notifications"}}));});
self.addEventListener("notificationclick",event=>{event.notification.close();event.waitUntil(self.clients.openWindow("/workspace?tab=notifications"));});
