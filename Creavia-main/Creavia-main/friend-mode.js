import { initializeApp } from "https://www.gstatic.com/firebasejs/9.6.1/firebase-app.js";
import { getAuth, RecaptchaVerifier, signInWithPhoneNumber } from "https://www.gstatic.com/firebasejs/9.6.1/firebase-auth.js";
import { getDatabase, ref, set, get } from "https://www.gstatic.com/firebasejs/9.6.1/firebase-database.js"; // Added 'get' for reading lastWeather

// Firebase Configuration
const firebaseConfig = {
  apiKey: "AIzaSyDN7sfj608VAXWN9PhjLeYxR-tw7_tM2TY",
  authDomain: "weather-emotion-54198.firebaseapp.com",
  databaseURL: "https://weather-emotion-54198-default-rtdb.asia-southeast1.firebasedatabase.app",
  projectId: "weather-emotion-54198",
  storageBucket: "weather-emotion-54198.appspot.com",
  messagingSenderId: "2402131884",
  appId: "1:2402131884:web:cfeaba045137bfd66c6409",
  measurementId: "G-7EV72BBKC2"
};

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getDatabase(app);
auth.useDeviceLanguage();

// reCAPTCHA Setup
let recaptchaVerifier;
window.onload = () => {
  try {
    recaptchaVerifier = new RecaptchaVerifier('recaptcha-container', {
      size: 'invisible',
      callback: () => console.log("reCAPTCHA solved!")
    }, auth);
    recaptchaVerifier.render();
    console.log("reCAPTCHA initialized successfully.");
  } catch (error) {
    console.error("reCAPTCHA setup failed:", error);
  }
};

let confirmationResult = null;
let currentUserUID = null;
let pollingInterval = null; // For weather polling

// DOM Elements
const yourNumber = document.getElementById("your-number");
const verifyBtn = document.getElementById("verify-btn");
const otpSection = document.getElementById("otp-section");
const otpInput = document.getElementById("otp");
const verifyOtpBtn = document.getElementById("verify-otp");
const friendNumber = document.getElementById("friend-number");
const confirmnumber = document.getElementById("Confirm-friend-number");
const friendnamesection = document.getElementById("friend-name-section");
const friendname = document.getElementById("friend-name");
const friendlocationsection = document.getElementById("friend-location-section");
const friendlocation = document.getElementById("friend-location");
const relation = document.getElementById("relation");
const advancedMode = document.getElementById("advanced-mode");
const advancedFields = document.getElementById("advanced-fields");
const disableSend = document.getElementById("disable-send");
const friendSafe = document.getElementById("friend-safe");
const sendBtn = document.getElementById("send-msg-btn");

const OPEN_WEATHER_API_KEY = "9bbddb493d288d7ac3c813d339be9baa";
const defaultSongUrl = "https://www.youtube.com/watch?v=dQw4w9WgXcQ";

// Weather API Fetch
async function fetchWeather(location) {
  const url = `https://api.openweathermap.org/data/2.5/weather?q=${encodeURIComponent(location)}&appid=${OPEN_WEATHER_API_KEY}&units=metric`;
  try {
    const response = await fetch(url);
    if (!response.ok) throw new Error("Failed to fetch weather");
    const data = await response.json();
    return {
      main: data.weather[0].main,
      description: data.weather[0].description,
      temp: data.main.temp,
    };
  } catch (err) {
    console.error("Weather fetch error:", err);
    return null;
  }
}

// Get Sweet Message Based on Weather (Updated for Advanced Mode)
function getSweetMessage(weatherMain, useAdvanced = false) {
  if (useAdvanced) {
    const weatherMap = {
      clear: { msg: document.getElementById("sunny-msg").value.trim(), song: document.getElementById("sunny-song").value.trim() },
      clouds: { msg: document.getElementById("cloudy-msg").value.trim(), song: document.getElementById("cloudy-song").value.trim() },
      rain: { msg: document.getElementById("rainy-msg").value.trim(), song: document.getElementById("rainy-song").value.trim() },
      snow: { msg: document.getElementById("cold-msg").value.trim(), song: document.getElementById("cold-song").value.trim() },
    };
    const custom = weatherMap[weatherMain.toLowerCase()] || {};
    return {
      message: custom.msg || "Hope you're having a wonderful day!",
      song: custom.song || defaultSongUrl
    };
  }

  let message;
  switch (weatherMain.toLowerCase()) {
    case "rain":
    case "rainy":
      message = "Hey! It's raining there. Don't forget your umbrella ☔!";
      break;
    case "clear":
      message = "It's a bright and sunny day! Stay happy and smile 😊";
      break;
    case "clouds":
    case "cloudy":
      message = "Cloudy skies above, but your smile brightens the day ☁😊";
      break;
    case "snow":
      message = "Snowfall magic is happening! Keep warm and cozy ❄";
      break;
    default:
      message = "Hope you're having a wonderful day!";
  }
  return { message, song: defaultSongUrl };
}

// Save Friend Data to Firebase (Background, with Notifications)
async function saveFriendData() {
  if (!currentUserUID) {
    alert("User not authenticated! Please verify your number.");
    return false;
  }

  const friendData = {
    number: friendNumber.value.trim(),
    name: friendname.value.trim(),
    location: friendlocation.value.trim(),
    relation: relation.value,
    advancedMode: advancedMode.checked,
    disableSend: disableSend.checked,
    friendSafe: friendSafe.checked,
  };

  if (!friendData.number || !friendData.name || !friendData.location) {
    alert("Please fill all friend details!");
    return false;
  }

  try {
    await set(ref(db, `users/${currentUserUID}/friends/${friendData.number}`), {
      ...friendData,
      lastWeather: null
    });
    console.log("Friend data saved successfully in background for:", friendData.number);
    alert("Friend data saved successfully!");
    return true;
  } catch (err) {
    console.error("Error saving friend data:", err);
    alert("Error saving friend data: " + err.message);
    return false;
  }
}

// 🔁 Updated Instant Notify Function (With Checks for All Toggles)
async function instantNotify(friendData, weather) {
  if (disableSend.checked) {
    console.log("Sending disabled for friend:", friendData.number);
    return;
  }

  if (friendSafe.checked) {
    console.log("Friend Safe Mode enabled for friend:", friendData.number);
    return;
  }

  const { message, song } = getSweetMessage(weather.main, advancedMode.checked);
  const finalMessage = `${message}\n\nWeather: ${weather.main}, ${weather.description}, Temp: ${weather.temp}°C\nListen to this: ${song}`;

  if (Notification.permission !== "granted") {
    const permission = await Notification.requestPermission();
    if (permission !== "granted") {
      console.log("Notification permission denied for friend:", friendData.number);
      return;
    }
  }

  const notification = new Notification(`Weather update for ${friendData.name}`, {
    body: finalMessage,
    icon: "https://cdn-icons-png.flaticon.com/512/1116/1116453.png",
    tag: friendData.number
  });

  notification.onclick = () => {
    const whatsappURL = `https://wa.me/${friendData.number.replace(/\D/g, "")}?text=${encodeURIComponent(finalMessage)}`;
    window.open(whatsappURL, "_blank");
    notification.close();
  };

  try {
    await set(ref(db, `users/${currentUserUID}/friends/${friendData.number}/lastWeather`), weather);
    console.log("Weather notification sent successfully for:", friendData.number);
  } catch (err) {
    console.error("Error updating lastWeather:", err);
  }
}

// New: Start Weather Polling for Changes
function startWeatherPolling(friendData) {
  if (pollingInterval) clearInterval(pollingInterval); // Clear any existing
  pollingInterval = setInterval(async () => {
    console.log("Polling weather for friend:", friendData.number);
    const currentWeather = await fetchWeather(friendData.location);
    if (!currentWeather) return;

    // Get last weather from Firebase
    try {
      const lastWeatherRef = ref(db, `users/${currentUserUID}/friends/${friendData.number}/lastWeather`);
      const snapshot = await get(lastWeatherRef);
      const lastWeather = snapshot.val();

      // Check if weather changed (compare main condition)
      if (!lastWeather || lastWeather.main !== currentWeather.main) {
        console.log("Weather changed for friend:", friendData.number, "from", lastWeather?.main, "to", currentWeather.main);
        await instantNotify(friendData, currentWeather); // Send notification
      } else {
        console.log("No weather change for friend:", friendData.number);
      }
    } catch (err) {
      console.error("Error checking last weather:", err);
    }
  }, 600000); // Poll every 10 minutes (adjust as needed, e.g., 300000 for 5 min)
}

// Stop Polling (e.g., on page unload or when toggles change)
function stopWeatherPolling() {
  if (pollingInterval) {
    clearInterval(pollingInterval);
    pollingInterval = null;
    console.log("Weather polling stopped.");
  }
}

// Phone Auth OTP Handling
verifyBtn.addEventListener("click", () => {
  console.log("Verify button clicked");
  const phoneNumber = yourNumber.value.trim();
  if (!phoneNumber.startsWith("+")) {
    alert("Please enter a valid phone number with country code (e.g., +91)");
    return;
  }

  try {
    signInWithPhoneNumber(auth, phoneNumber, recaptchaVerifier)
      .then((result) => {
        confirmationResult = result;
        otpSection.style.display = "block";
        alert("OTP sent to " + phoneNumber);
        console.log("OTP sent successfully");
      })
      .catch((error) => {
        console.error("OTP send failed:", error);
        alert("Failed to send OTP: " + error.message);
      });
  } catch (error) {
    console.error("Error in verify button handler:", error);
  }
});

verifyOtpBtn.addEventListener("click", () => {
  const otp = otpInput.value.trim();
  if (!otp) return alert("Please enter the OTP");

  confirmationResult.confirm(otp)
    .then((result) => {
      alert("Phone number verified successfully!");
      currentUserUID = result.user.uid;
      console.log("User UID:", currentUserUID);

      [friendNumber, friendname, friendlocation, relation, advancedMode, disableSend, friendSafe, sendBtn].forEach(el => el.disabled = false);
    })
    .catch((error) => {
      alert("OTP verification failed: " + error.message);
      console.error("OTP verification error:", error);
    });
});

confirmnumber.addEventListener("click", () => {
  friendnamesection.style.display = "block";
  friendlocationsection.style.display = "block";
});

advancedMode.addEventListener("change", () => {
  advancedFields.style.display = advancedMode.checked ? "block" : "none";
});

// Event Listeners for Checkboxes (With Success Notifications and Background Saves)
disableSend.addEventListener("change", async () => {
  const status = disableSend.checked ? "enabled" : "disabled";
  alert(`Disable sending messages ${status} successfully!`);
  console.log(`Disable send ${status} for current friend.`);
  await saveFriendData();
  // Restart polling if toggles change (to respect new settings)
  if (currentUserUID && friendNumber.value.trim()) {
    const friendData = { number: friendNumber.value.trim(), name: friendname.value.trim(), location: friendlocation.value.trim(), relation: relation.value };
    startWeatherPolling(friendData);
  }
});

friendSafe.addEventListener("change", async () => {
  const status = friendSafe.checked ? "enabled" : "disabled";
  alert(`Friend Safe Mode ${status} successfully!`);
  console.log(`Friend Safe Mode ${status} for current friend.`);
  await saveFriendData();
  if (currentUserUID && friendNumber.value.trim()) {
    const friendData = { number: friendNumber.value.trim(), name: friendname.value.trim(), location: friendlocation.value.trim(), relation: relation.value };
    startWeatherPolling(friendData);
  }
});

sendBtn.addEventListener("click", async () => {
  if (!currentUserUID) {
    alert("Please verify your number first.");
    return;
  }

  const saveSuccess = await saveFriendData();
  if (!saveSuccess) return;

  const friendData = {
    number: friendNumber.value.trim(),
    name: friendname.value.trim(),
    location: friendlocation.value.trim(),
    relation: relation.value,
    advancedMode: advancedMode.checked,
    disableSend: disableSend.checked,
    friendSafe: friendSafe.checked,
  };

  // Initial notify and start polling
  const weather = await fetchWeather(friendData.location);
  if (weather) {
    await instantNotify(friendData, weather);
    startWeatherPolling(friendData); // Start recurring checks
    alert("Weather notification sent and polling started! You'll get updates on changes.");
  } else {
    alert("Failed to fetch initial weather.");
  }
});

// Stop polling on page unload
window.addEventListener("beforeunload", stopWeatherPolling);