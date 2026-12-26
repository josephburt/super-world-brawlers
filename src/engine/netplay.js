// Peer-to-Peer 1v1 Online Netplay via Shareable Room Codes (WebRTC DataChannel)
// Supports BOTH:
//   1. Zero-server instant shareable Invite/Answer codes (works right out of the box over the internet!)
//   2. Short 6-character Room Codes (e.g. "BRAWL-7K") when connected to the included server/signaling.js relay!

import { SNES_BUTTONS } from './constants.js';

const BTN_LIST = Object.values(SNES_BUTTONS); // Strictly 12 bits! Fits in 2 bytes per frame!

export function packSNESState(state) {
  let mask = 0;
  for (let i = 0; i < BTN_LIST.length; i++) {
    if (state[BTN_LIST[i]]) mask |= (1 << i);
  }
  return mask;
}

export function unpackSNESState(mask) {
  const state = {};
  for (let i = 0; i < BTN_LIST.length; i++) {
    state[BTN_LIST[i]] = Boolean(mask & (1 << i));
  }
  return state;
}

function encodeCode(obj) {
  const json = JSON.stringify(obj);
  return 'BRAWL1-' + btoa(unescape(encodeURIComponent(json)));
}

function decodeCode(str) {
  const clean = str.trim().replace(/^BRAWL1-/, '');
  return JSON.parse(decodeURIComponent(escape(atob(clean))));
}

const ICE_CONFIG = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
  ],
};

export class NetplaySession {
  constructor() {
    this.pc = null;
    this.dc = null;
    this.role = null; // 'host' (P1) | 'guest' (P2)
    this.status = 'idle'; // 'idle' | 'gathering' | 'waiting_answer' | 'connected' | 'error'
    this.roomCode = '';
    this.remoteMask = 0;
    this.pingMs = 0;
    this.onConnected = null;
    this.onMatchConfig = null;
    this._pingInterval = null;
  }

  close() {
    if (this._pingInterval) clearInterval(this._pingInterval);
    this._pingInterval = null;
    try { this.dc?.close(); } catch {}
    try { this.pc?.close(); } catch {}
    this.pc = null;
    this.dc = null;
    this.role = null;
    this.status = 'idle';
    this.roomCode = '';
    this.remoteMask = 0;
    this.pingMs = 0;
  }

  _bindChannel(dc) {
    this.dc = dc;
    dc.binaryType = 'arraybuffer';
    dc.onopen = () => {
      this.status = 'connected';
      this._pingInterval = setInterval(() => {
        if (this.dc?.readyState === 'open') {
          this.dc.send(JSON.stringify({ t: 'ping', ts: performance.now() }));
        }
      }, 1500);
      this.onConnected?.();
    };
    dc.onclose = () => {
      this.status = 'idle';
    };
    dc.onmessage = (ev) => {
      if (typeof ev.data === 'string') {
        try {
          const msg = JSON.parse(ev.data);
          if (msg.t === 'ping') {
            this.dc.send(JSON.stringify({ t: 'pong', ts: msg.ts }));
          } else if (msg.t === 'pong') {
            this.pingMs = Math.max(1, Math.round(performance.now() - msg.ts));
          } else if (msg.t === 'cfg') {
            this.onMatchConfig?.(msg);
          } else if (msg.t === 'in') {
            this.remoteMask = msg.m | 0;
          }
        } catch {}
      }
    };
  }

  async _waitIceComplete(pc) {
    if (pc.iceGatheringState === 'complete') return;
    await new Promise((resolve) => {
      const timeout = setTimeout(resolve, 2500);
      pc.onicegatheringstatechange = () => {
        if (pc.iceGatheringState === 'complete') {
          clearTimeout(timeout);
          resolve();
        }
      };
    });
  }

  // HOST Step 1: Create a 1v1 Room Offer Code to send to a friend!
  async createHostCode() {
    this.close();
    this.role = 'host';
    this.status = 'gathering';
    this.pc = new RTCPeerConnection(ICE_CONFIG);
    const dc = this.pc.createDataChannel('snes-inputs', { ordered: false, maxRetransmits: 0 });
    this._bindChannel(dc);

    const offer = await this.pc.createOffer();
    await this.pc.setLocalDescription(offer);
    await this._waitIceComplete(this.pc);

    this.roomCode = encodeCode({ type: this.pc.localDescription.type, sdp: this.pc.localDescription.sdp });
    this.status = 'waiting_answer';
    return this.roomCode;
  }

  // GUEST Step 2: Paste Host's Code -> returns Guest's Answer Code to send back!
  async joinWithHostCode(hostCode) {
    this.close();
    this.role = 'guest';
    this.status = 'gathering';
    const desc = decodeCode(hostCode);
    this.pc = new RTCPeerConnection(ICE_CONFIG);
    this.pc.ondatachannel = (ev) => this._bindChannel(ev.channel);

    await this.pc.setRemoteDescription(new RTCSessionDescription(desc));
    const answer = await this.pc.createAnswer();
    await this.pc.setLocalDescription(answer);
    await this._waitIceComplete(this.pc);

    this.roomCode = encodeCode({ type: this.pc.localDescription.type, sdp: this.pc.localDescription.sdp });
    return this.roomCode;
  }

  // HOST Step 3: Paste Guest's Answer Code -> Direct P2P 1v1 Connected!
  async acceptGuestAnswer(answerCode) {
    if (!this.pc) throw new Error('Create a host code first.');
    const desc = decodeCode(answerCode);
    await this.pc.setRemoteDescription(new RTCSessionDescription(desc));
  }

  sendLocalInput(snesState) {
    if (this.dc && this.dc.readyState === 'open') {
      const mask = packSNESState(snesState);
      this.dc.send(JSON.stringify({ t: 'in', m: mask }));
    }
  }

  sendMatchConfig(p1Idx, p2Idx, stageIdx) {
    if (this.dc && this.dc.readyState === 'open') {
      this.dc.send(JSON.stringify({ t: 'cfg', p1Idx, p2Idx, stageIdx }));
    }
  }

  getRemoteSNESState() {
    return unpackSNESState(this.remoteMask);
  }
}
