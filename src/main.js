import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { WebviewWindow, getCurrentWebviewWindow } from "@tauri-apps/api/webviewWindow";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { Image } from "@tauri-apps/api/image";
import { getVersion } from "@tauri-apps/api/app";
import { runResyncTick, updateResyncGate, LIVE_EDGE_S, RESYNC_THRESHOLD_OFFSET_S } from "./live-sync.js";
import { shouldRefreshGrid, buildThumbnailUrl, GRID_AUTO_REFRESH_MS } from "./grid-refresh.js";

const isPlayerWindow = window.location.hash.startsWith("#player/");
const chatChannel = isPlayerWindow ? window.location.hash.slice("#player/".length) : null;
let myTwitchUsername = null;
let pendingLocalEchoes = 0;
const pendingLocalMessages = [];
const ECHO_TIMEOUT_MS = 5000;

const connectBtn = document.getElementById("connect-btn");
const channelInput = document.getElementById("channel-input");
const backToGridBtn = document.getElementById("back-to-grid-btn");
const connectScreen = document.getElementById("connect-screen");
const streamLayout = document.getElementById("stream-layout");
const videoPlayer = document.getElementById("player");
let chatIframe = document.getElementById("chat");
const errorMsg = document.getElementById("error-msg");
const qualitySelect = document.getElementById("quality-select");
const authBtn = document.getElementById("auth-btn");
const latencyDisplay = document.getElementById("latency-display");
const livesyncInput = document.getElementById("livesync-input");
const targetLatencyDisplay = document.getElementById("target-latency-display");
const stallCountDisplay = document.getElementById("stall-count-display");
const resetInfoDisplay = document.getElementById("reset-info-display");
const speedSelect = document.getElementById("speed-select");
const pipBtn = document.getElementById("pip-btn");
const chatToggleBtn = document.getElementById("chat-toggle-btn");
const autoSpeedDisplay = document.getElementById("auto-speed-display");
const goLiveBtn = document.getElementById("go-live-btn");
const qualityLabel = document.querySelector('label[for="quality-select"]');
const speedLabel = document.querySelector(".speed-label");
const gridScreen = document.getElementById("grid-screen");
const gridHeader = document.querySelector(".grid-header");
const gridContainer = document.getElementById("grid-container");
const gridTitle = document.getElementById("grid-title");
const gridRefreshBtn = document.getElementById("grid-refresh-btn");
const gridManualBtn = document.getElementById("grid-manual-btn");
const readonlyChat = document.getElementById("readonly-chat");
const readonlyChatMessages = document.getElementById("readonly-chat-messages");
const chatRoomState = document.getElementById("chat-room-state");
const newMessagesBtn = document.getElementById("new-messages-btn");

const USE_CUSTOM_CHAT = true;
const MAX_CHAT_MESSAGES = 500;
let chatUserScrolled = false;
let pendingMessages = 0;
let lastMessageUser = "";
let emoteSize = 2;
let channelEmotes = new Map();
let channelBadges = new Map();
let bttvEmotes = new Map();
let bttvGlobalsLoaded = false;
let currentChannelId = "";
let chatUsers = new Set();
let chatUserRoles = new Map();
let userListVisible = false;

const GLOBAL_BADGES = {
  "broadcaster/1": "https://static-cdn.jtvnw.net/badges/v1/5527c58c-fb7d-422d-b71b-f309dcb85cc1/1",
  "moderator/1": "https://static-cdn.jtvnw.net/badges/v1/3267646d-33f0-4b17-b3df-f923a41db1d0/1",
  "vip/1": "https://static-cdn.jtvnw.net/badges/v1/b817aba4-fad8-49e2-b88a-7cc744dfa6ec/1",
  "turbo/1": "https://static-cdn.jtvnw.net/badges/v1/d7342363-a016-4aab-9585-4e6e6f1b80c7/1",
  "premium/1": "https://static-cdn.jtvnw.net/badges/v1/bbbe0db0-a598-423e-86d0-f9fb98ca1933/1",
  "partner/1": "https://static-cdn.jtvnw.net/badges/v1/d12a2e27-16f6-41d0-ab77-b780518f00a3/1",
  "staff/1": "https://static-cdn.jtvnw.net/badges/v1/d97c37bd-a6f5-4c38-8f57-4e4bef88af34/1",
  "founder/1": "https://static-cdn.jtvnw.net/badges/v1/511b78a9-ab37-472f-9569-457753bbe7d3/1",
  "no_audio/1": "https://static-cdn.jtvnw.net/badges/v1/aef2cd08-f29b-45a1-8c12-d44d7fd5e6f0/1",
  "no_video/1": "https://static-cdn.jtvnw.net/badges/v1/199a0dba-58f3-494e-a7fc-1fa0a1001fb8/1",
  "subscriber/0": "https://static-cdn.jtvnw.net/badges/v1/5d9f2208-5dd8-11e7-8513-2ff4adfae661/1",
  "bits-charity/1": "https://static-cdn.jtvnw.net/badges/v1/87498e9a-c32e-488f-9ff8-b7eeabcfda14/1",
  "bits-charity/2": "https://static-cdn.jtvnw.net/badges/v1/87498e9a-c32e
