const started = document.createElement("p");
started.textContent = "Page script loaded at " + new Date().toLocaleString() + ".";
document.querySelector("main").append(started);
