const form = document.querySelector('#join-form');
const joinButton = document.querySelector('#join-button');
const status = document.querySelector('#status');
const controls = document.querySelector('#controls');
const micButton = document.querySelector('#mic-button');
const leaveButton = document.querySelector('#leave-button');
const micHelp = document.querySelector('#mic-help');
const playbackButton = document.querySelector('#playback-button');
const connectedRoom = document.querySelector('#connected-room');

let room = null;
let connected = false;
let micEnabled = false;
let joining = false;
const remoteAudio = new Map();

function setStatus(message, error = false) {
  status.textContent = message;
  status.classList.toggle('error', error);
}

function attachTrack(track, publication) {
  if (track.kind !== 'audio') return;
  let element = remoteAudio.get(track.sid);
  if (!element) {
    element = track.attach();
    element.autoplay = true;
    element.playsInline = true;
    element.dataset.trackSid = track.sid;
    document.body.append(element);
    remoteAudio.set(track.sid, element);
  }
  if (publication?.trackSid) element.dataset.trackSid = publication.trackSid;
}

function detachTrack(track) {
  const elements = track.detach();
  for (const element of elements) element.remove();
  remoteAudio.delete(track.sid);
}

function clearRemoteAudio() {
  for (const element of remoteAudio.values()) element.remove();
  remoteAudio.clear();
}

function showConnected(label) {
  controls.hidden = false;
  form.hidden = true;
  connectedRoom.textContent = label;
}

function showJoinForm() {
  controls.hidden = true;
  form.hidden = false;
  micEnabled = false;
  micButton.textContent = 'Ativar microfone';
  micButton.classList.remove('muted');
  micButton.setAttribute('aria-pressed', 'false');
  micHelp.hidden = true;
  playbackButton.hidden = true;
  clearRemoteAudio();
  setStatus('Você saiu da mesa.');
}

async function disconnect() {
  if (leaveButton.disabled) return;
  leaveButton.disabled = true;
  const oldRoom = room;
  room = null;
  connected = false;
  if (!oldRoom) {
    showJoinForm();
    leaveButton.disabled = false;
    return;
  }
  try {
    await oldRoom.disconnect();
  } catch (error) {
    console.warn('Falha ao encerrar a conexão de voz.', error);
  } finally {
    showJoinForm();
    leaveButton.disabled = false;
  }
}

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (joining || connected) return;
  if (!window.LivekitClient?.Room) {
    setStatus('O cliente de áudio não carregou. Atualize a página.', true);
    return;
  }
  const data = new FormData(form);
  const selectedRoom = String(data.get('room'));
  const accessCode = String(data.get('accessCode') ?? '').trim();
  if (!accessCode) {
    setStatus('Digite o código de acesso da sessão.', true);
    return;
  }

  joining = true;
  joinButton.disabled = true;
  setStatus('Conectando à mesa…');
  try {
    const response = await fetch('/api/join', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ room: selectedRoom, accessCode }),
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(payload.error || payload.message || 'Código inválido ou sessão indisponível.');
    if (!payload.url || !payload.token) throw new Error('O servidor não enviou os dados da conexão.');

    room = new window.LivekitClient.Room({ adaptiveStream: true, dynacast: true });
    room.on(window.LivekitClient.RoomEvent.TrackSubscribed, attachTrack);
    room.on(window.LivekitClient.RoomEvent.TrackUnsubscribed, detachTrack);
    const joinedRoom = room;
    const updatePlayback = () => {
      if (room === joinedRoom) playbackButton.hidden = joinedRoom.canPlaybackAudio;
    };
    room.on(window.LivekitClient.RoomEvent.AudioPlaybackStatusChanged, updatePlayback);
    room.on(window.LivekitClient.RoomEvent.Disconnected, () => {
      if (room !== joinedRoom) return;
      connected = false;
      room = null;
      showJoinForm();
      setStatus('A conexão foi encerrada. Entre novamente para voltar.', true);
    });
    await joinedRoom.connect(payload.url, payload.token);
    if (room !== joinedRoom) return;
    connected = true;
    for (const participant of room.remoteParticipants.values()) {
      for (const publication of participant.audioTrackPublications.values()) {
        if (publication.track) attachTrack(publication.track, publication);
      }
    }
    const roomLabel = selectedRoom === 'a' ? 'Salão do Corvo' : 'Estação Érebo';
    showConnected(roomLabel);
    updatePlayback();
    setStatus('Conectado. Você pode ativar o microfone quando quiser.');
  } catch (error) {
    if (room) {
      try { await room.disconnect(); } catch {}
      room = null;
    }
    clearRemoteAudio();
    setStatus(error.message || 'Não foi possível entrar na mesa.', true);
  } finally {
    joining = false;
    joinButton.disabled = false;
  }
});

micButton.addEventListener('click', async () => {
  if (!room || !connected) return;
  const joinedRoom = room;
  micButton.disabled = true;
  try {
    await joinedRoom.localParticipant.setMicrophoneEnabled(!micEnabled);
    if (room !== joinedRoom) return;
    micEnabled = !micEnabled;
    micButton.textContent = micEnabled ? 'Desativar microfone' : 'Ativar microfone';
    micButton.classList.toggle('muted', !micEnabled);
    micButton.setAttribute('aria-pressed', String(micEnabled));
    micHelp.hidden = true;
    setStatus(micEnabled ? 'Microfone ativo.' : 'Microfone desligado. Você continua ouvindo.');
  } catch {
    if (room !== joinedRoom) return;
    micHelp.textContent = 'Não foi possível acessar o microfone. Confira as permissões do navegador e tente novamente.';
    micHelp.hidden = false;
    setStatus('A conexão de áudio continua ativa.', true);
  } finally {
    micButton.disabled = false;
  }
});

playbackButton.addEventListener('click', async () => {
  try {
    await room?.startAudio();
  } catch {
    if (room) setStatus('Não foi possível iniciar a reprodução. Tente de novo.', true);
  }
});

leaveButton.addEventListener('click', disconnect);
window.addEventListener('pagehide', () => {
  if (room) void room.disconnect();
});
