function OptanonWrapper() {}

// The published domain configuration can't persist consent on loopback hosts.
const localPreview = ["localhost", "127.0.0.1", "[::1]"].includes(location.hostname);
const oneTrust = document.createElement("script");
oneTrust.src = "https://cdn.cookielaw.org/scripttemplates/otSDKStub.js";
oneTrust.charset = "UTF-8";
oneTrust.dataset.domainScript = "019e6eb7-ce82-700d-ab43-3a3e0ff71ffc" + (localPreview ? "-test" : "");
document.head.appendChild(oneTrust);
