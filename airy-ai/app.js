const API_URL = "https://YOUR-WORKER-NAME.YOUR-SUBDOMAIN.workers.dev";

const messages = document.getElementById("messages");
const promptBox = document.getElementById("prompt");
const sendButton = document.getElementById("send");
const micButton = document.getElementById("mic");
const typing = document.getElementById("typing");

let conversation = [];
let busy = false;
let recognition = null;

// CLOCK
function updateClock() {
  document.getElementById("clock").textContent =
    new Date().toLocaleTimeString([], { hour12: false });
}

updateClock();
setInterval(updateClock, 1000);

// DISPLAY MESSAGES
function addMessage(role, text) {
  const row = document.createElement("div");
  row.className = "message";

  if (role === "user") {
    row.classList.add("user-message");
  }

  const avatar = document.createElement("div");
  avatar.className = "avatar";
  avatar.textContent = role === "user" ? "Y" : "A";

  const content = document.createElement("div");

  const name = document.createElement("strong");
  name.textContent = role === "user" ? "YOU" : "AIRY";

  const paragraph = document.createElement("p");
  paragraph.textContent = text;

  content.append(name, paragraph);
  row.append(avatar, content);
  messages.appendChild(row);

  messages.scrollTop = messages.scrollHeight;
}

// AIRY SPEAKS
function speak(text) {
  if (!("speechSynthesis" in window)) return;

  window.speechSynthesis.cancel();

  const speech = new SpeechSynthesisUtterance(text);

  speech.lang = "en-ZA";
  speech.rate = 1;
  speech.pitch = 0.95;
  speech.volume = 1;

  const voices = speechSynthesis.getVoices();

  const voice =
    voices.find(v => /Google UK English Male|Microsoft George|Daniel/i.test(v.name)) ||
    voices.find(v => v.lang.startsWith("en"));

  if (voice) speech.voice = voice;

  speechSynthesis.speak(speech);
}

// LOCAL COMMANDS
function localCommand(text) {
  const command = text.toLowerCase();

  if (
    command.includes("what time") ||
    command.includes("what date")
  ) {
    const answer =
      "The current date and time is " +
      new Date().toLocaleString();

    addMessage("assistant", answer);
    conversation.push({
      role: "assistant",
      content: answer
    });

    speak(answer);
    return true;
  }

  const websites = [
    { name: "Google", url: "https://google.com" },
    { name: "YouTube", url: "https://youtube.com" },
    { name: "GitHub", url: "https://github.com" },
    { name: "Gmail", url: "https://mail.google.com" },
    { name: "Wikipedia", url: "https://wikipedia.org" }
  ];

  const website = websites.find(site =>
    command.includes("open " + site.name.toLowerCase())
  );

  if (website) {
    const answer = "Opening " + website.name + " for you.";

    addMessage("assistant", answer);
    conversation.push({
      role: "assistant",
      content: answer
    });

    speak(answer);
    window.open(website.url, "_blank", "noopener,noreferrer");

    return true;
  }

  return false;
}

// SEND MESSAGE TO AI
async function sendMessage(text) {
  const message = text.trim();

  if (!message || busy) return;

  promptBox.value = "";

  addMessage("user", message);

  conversation.push({
    role: "user",
    content: message
  });

  if (localCommand(message)) return;

  if (conversation.length > 16) {
    conversation = conversation.slice(-16);
  }

  busy = true;
  sendButton.disabled = true;
  typing.classList.remove("hidden");

  document.getElementById("ai-state").textContent = "PROCESSING";
  document.getElementById("core-caption").textContent =
    "AIRY IS THINKING";

  try {
    if (API_URL.includes("YOUR-WORKER-NAME")) {
      throw new Error(
        "Please connect your Cloudflare Worker URL in app.js."
      );
    }

    const response = await fetch(API_URL + "/chat", {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        messages: conversation
      })
    });

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.error || "AI connection failed.");
    }

    const answer = data.reply;

    conversation.push({
      role: "assistant",
      content: answer
    });

    addMessage("assistant", answer);
    speak(answer);

  } catch (error) {
    addMessage(
      "assistant",
      "I'm having trouble connecting right now. " + error.message
    );

  } finally {
    busy = false;
    sendButton.disabled = false;

    typing.classList.add("hidden");

    document.getElementById("ai-state").textContent = "READY";
    document.getElementById("core-caption").textContent =
      "AIRY IS LISTENING";

    promptBox.focus();
  }
}

// SEND BUTTON
sendButton.addEventListener("click", () => {
  sendMessage(promptBox.value);
});

// ENTER TO SEND
promptBox.addEventListener("keydown", event => {
  if (event.key === "Enter" && !event.shiftKey) {
    event.preventDefault();
    sendMessage(promptBox.value);
  }
});

// QUICK PROMPTS
document.querySelectorAll("[data-prompt]").forEach(button => {
  button.addEventListener("click", () => {
    sendMessage(button.dataset.prompt);
  });
});

// QUICK COMMANDS
document.querySelectorAll("[data-command]").forEach(button => {
  button.addEventListener("click", () => {
    sendMessage(button.dataset.command);
  });
});

// OPEN WEBSITES
document.querySelectorAll("[data-open]").forEach(button => {
  button.addEventListener("click", () => {
    window.open(
      button.dataset.open,
      "_blank",
      "noopener,noreferrer"
    );
  });
});

// VOICE RECOGNITION
micButton.addEventListener("click", () => {
  const SpeechRecognition =
    window.SpeechRecognition ||
    window.webkitSpeechRecognition;

  if (!SpeechRecognition) {
    addMessage(
      "assistant",
      "Your browser does not support voice recognition. Please try Chrome or Edge."
    );
    return;
  }

  if (recognition) {
    recognition.stop();
    return;
  }

  recognition = new SpeechRecognition();

  recognition.lang = "en-ZA";
  recognition.interimResults = false;
  recognition.maxAlternatives = 1;

  micButton.classList.add("recording");

  document.getElementById("voice-state").textContent =
    "LISTENING";

  document.getElementById("core-caption").textContent =
    "AIRY IS LISTENING TO YOU";

  recognition.onresult = event => {
    const spokenText = event.results[0][0].transcript;
    promptBox.value = spokenText;
    sendMessage(spokenText);
  };

  recognition.onerror = event => {
    addMessage(
      "assistant",
      "Voice recognition error: " + event.error
    );
  };

  recognition.onend = () => {
    micButton.classList.remove("recording");

    document.getElementById("voice-state").textContent =
      "STANDBY";

    document.getElementById("core-caption").textContent =
      "AIRY IS LISTENING";

    recognition = null;
  };

  recognition.start();
});

// CLEAR CHAT
document.getElementById("clear-chat").addEventListener("click", () => {
  conversation = [];
  messages.innerHTML = "";

  if ("speechSynthesis" in window) {
    speechSynthesis.cancel();
  }

  addMessage(
    "assistant",
    "Hello again. I am AIRY. What can I help you with?"
  );
});
