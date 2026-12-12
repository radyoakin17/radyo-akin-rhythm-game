import { useCallback, useEffect, useRef, useState } from 'react'
import './App.css'

const LANES = [
  { key: 'd', label: 'D', tone: 'Darbuka' },
  { key: 'f', label: 'F', tone: 'Tef' },
  { key: 'j', label: 'J', tone: 'Bas' },
  { key: 'k', label: 'K', tone: 'Vuruş' },
]

const MODES = {
  slow: { name: 'Yavaş Darbuka', bpm: 82, accent: '#F59E0B' },
  medium: { name: 'Orta Ritim', bpm: 108, accent: '#FBBF24' },
  fast: { name: 'Hızlı Davul', bpm: 142, accent: '#EAB308' },
}

function makeBuiltInNotes(mode) {
  const bpm = MODES[mode].bpm
  const beat = 60 / bpm
  const notes = []
  for (let i = 0; i < 72; i += 1) {
    const lane = i % 4
    if (mode === 'slow' && i % 8 === 6) continue
    if (mode === 'medium' && i % 7 === 5) continue
    notes.push({ id: `${mode}-${i}`, lane, time: 2 + i * beat * 0.5, hit: false })
  }
  return notes
}

function openYouTube() {
  window.open('https://youtube.com', '_blank', 'noopener,noreferrer')
}

function App() {
  const [screen, setScreen] = useState('menu')
  const [notes, setNotes] = useState([])
  const [score, setScore] = useState(0)
  const [combo, setCombo] = useState(0)
  const [judgement, setJudgement] = useState('DARBUKA SESİNİ HİSSET')
  const [muted, setMuted] = useState(false)
  const [trackName, setTrackName] = useState('')
  const [loadedFile, setLoadedFile] = useState(null)
  const [analysisStatus, setAnalysisStatus] = useState('')

  const laneRef = useRef(null)
  const audioRef = useRef(null)
  const audioContextRef = useRef(null)
  const analyserRef = useRef(null)
  const sourceRef = useRef(null)
  const startTimeRef = useRef(0)
  const notesRef = useRef([])
  const comboRef = useRef(0)
  const particlesRef = useRef([])
  const ringRef = useRef(null)
  const animationRef = useRef(null)
  const fileInputRef = useRef(null)

  useEffect(() => { notesRef.current = notes }, [notes])

  const ensureAudio = useCallback(() => {
    if (!audioContextRef.current) {
      const ctx = new (window.AudioContext || window.webkitAudioContext)()
      const analyser = ctx.createAnalyser()
      analyser.fftSize = 128
      analyser.smoothingTimeConstant = 0.82
      audioContextRef.current = ctx
      analyserRef.current = analyser
    }
    if (audioContextRef.current.state === 'suspended') audioContextRef.current.resume()
  }, [])

  const playPercussion = useCallback((lane) => {
    if (muted) return
    ensureAudio()
    const ctx = audioContextRef.current
    const now = ctx.currentTime

    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.type = lane === 2 ? 'sine' : lane === 1 ? 'triangle' : 'triangle'
    osc.frequency.setValueAtTime(lane === 2 ? 58 : lane === 1 ? 170 : lane === 0 ? 130 : 220, now)
    osc.frequency.exponentialRampToValueAtTime(lane === 2 ? 32 : 65, now + 0.09)
    gain.gain.setValueAtTime(lane === 2 ? 0.48 : 0.32, now)
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16)
    osc.connect(gain).connect(ctx.destination)
    osc.start(now)
    osc.stop(now + 0.17)

    if (lane === 1) {
      const noise = ctx.createBufferSource()
      const buffer = ctx.createBuffer(1, ctx.sampleRate * 0.05, ctx.sampleRate)
      const data = buffer.getChannelData(0)
      for (let i = 0; i < data.length; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length)
      noise.buffer = buffer
      noise.connect(gain)
      noise.start(now)
    }
  }, [ensureAudio, muted])

  const burst = useCallback((lane) => {
    const laneElement = laneRef.current?.children[lane]
    if (!laneElement) return
    const rect = laneElement.getBoundingClientRect()
    for (let i = 0; i < 18; i += 1) {
      particlesRef.current.push({
        x: rect.left + rect.width / 2,
        y: rect.top + rect.height - 74,
        vx: (Math.random() - 0.5) * 7,
        vy: -Math.random() * 7 - 1,
        life: 1,
        size: 2 + Math.random() * 4,
      })
    }
  }, [])

  const hitLane = useCallback((lane) => {
    if (screen !== 'game') return
    const elapsed = audioRef.current
      ? audioRef.current.currentTime
      : (performance.now() - startTimeRef.current) / 1000
    const hitLineTime = elapsed
    let closest = null
    let closestDelta = 999

    notesRef.current.forEach((note) => {
      if (!note.hit && note.lane === lane) {
        const delta = Math.abs(note.time - hitLineTime)
        if (delta < closestDelta) { closestDelta = delta; closest = note }
      }
    })

    if (closest && closestDelta < 0.28) {
      const quality = closestDelta < 0.10 ? 'MÜKEMMEL!' : 'İYİ!'
      const nextCombo = comboRef.current + 1
      comboRef.current = nextCombo
      const multiplier = nextCombo >= 8 ? 8 : nextCombo >= 4 ? 4 : nextCombo >= 2 ? 2 : 1
      setCombo(nextCombo)
      setScore((value) => value + (quality === 'MÜKEMMEL!' ? 150 : 90) * multiplier)
      setJudgement(`${quality}  KOMBO x${multiplier}`)
      closest.hit = true
      setNotes([...notesRef.current])
      playPercussion(lane)
      burst(lane)
    } else {
      comboRef.current = 0
      setCombo(0)
      setJudgement('ISKA')
    }
  }, [burst, playPercussion, screen])

  useEffect(() => {
    const keydown = (event) => {
      if (event.repeat) return
      const lane = LANES.findIndex((item) => item.key === event.key.toLowerCase())
      if (lane >= 0) {
        event.preventEvent?.()
        hitLane(lane)
        laneRef.current?.children[lane]?.classList.add('lane-active')
        window.setTimeout(() => laneRef.current?.children[lane]?.classList.remove('lane-active'), 110)
      }
    }
    const keyup = () => {}
    window.addEventListener('keydown', keydown)
    window.addEventListener('keyup', keyup)
    return () => {
      window.removeEventListener('keydown', keydown)
      window.removeEventListener('keyup', keyup)
    }
  }, [hitLane])

  useEffect(() => {
    if (screen !== 'game') return
    const canvas = document.querySelector('.effect-canvas')
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    const resize = () => {
      canvas.width = canvas.clientWidth * devicePixelRatio
      canvas.height = canvas.clientHeight * devicePixelRatio
      ctx.setTransform(devicePixelRatio, 0, 0, devicePixelRatio, 0, 0)
    }
    resize()

    const draw = () => {
      ctx.clearRect(0, 0, canvas.clientWidth, canvas.clientHeight)
      particlesRef.current = particlesRef.current.filter((particle) => particle.life > 0)
      particlesRef.current.forEach((particle) => {
        particle.x += particle.vx
        particle.y += particle.vy
        particle.vy += 0.12
        particle.life -= 0.018
        ctx.globalAlpha = particle.life
        ctx.fillStyle = '#FFF4B0'
        ctx.shadowBlur = 12
        ctx.shadowColor = '#F59E0B'
        ctx.beginPath()
        ctx.arc(particle.x, particle.y, particle.size, 0, Math.PI * 2)
        ctx.fill()
      })
      ctx.shadowBlur = 0
      ctx.globalAlpha = 1

      if (analyserRef.current) {
        const values = new Uint8Array(analyserRef.current.frequencyBinCount)
        analyserRef.current.getByteFrequencyData(values)
        const bass = values.slice(0, 8).reduce((sum, value) => sum + value, 0) / 8
        if (ringRef.current) {
          ringRef.current.style.setProperty('--bass', `${1 + bass / 650}`)
          ringRef.current.style.setProperty('--glow', `${Math.round(bass / 2)}px`)
        }
      }
      animationRef.current = requestAnimationFrame(draw)
    }
    draw()
    window.addEventListener('resize', resize)
    return () => {
      window.removeEventListener('resize', resize)
      cancelAnimationFrame(animationRef.current)
    }
  }, [screen])

  const startBuiltIn = (selectedMode) => {
    ensureAudio()
    setTrackName(MODES[selectedMode].name)
    setLoadedFile(null)
    setScreen('game')
    setScore(0)
    setCombo(0)
    comboRef.current = 0
    setJudgement('HAZIR OL')

    const generated = makeBuiltInNotes(selectedMode)
    setNotes(generated)
    notesRef.current = generated
    startTimeRef.current = performance.now()

    if (audioRef.current) {
      audioRef.current.pause()
      audioRef.current.removeAttribute('src')
    }

    window.setTimeout(() => {
      const ctx = audioContextRef.current
      if (!ctx) return
      const beatMs = (60 / MODES[selectedMode].bpm) * 1000
      const interval = window.setInterval(() => {
        if (screen === 'menu') return
        const pulse = ctx.createOscillator()
        const gain = ctx.createGain()
        pulse.frequency.setValueAtTime(72, ctx.currentTime)
        pulse.frequency.exponentialRampToValueAtTime(38, ctx.currentTime + 0.12)
        gain.gain.setValueAtTime(0.22, ctx.currentTime)
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.14)
        pulse.connect(gain).connect(ctx.destination)
        pulse.start()
        pulse.stop(ctx.currentTime + 0.15)
      }, beatMs)
      window.setTimeout(() => window.clearInterval(interval), beatMs * 72)
    }, 150)
  }

  const analyzeAudio = async (file) => {
    ensureAudio()
    setAnalysisStatus('Ses frekansları analiz ediliyor...')
    const buffer = await file.arrayBuffer()
    const ctx = audioContextRef.current
    const decoded = await ctx.decodeAudioData(buffer.slice(0))
    const channel = decoded.getChannelData(0)
    const step = Math.max(1, Math.floor(decoded.sampleRate / 40))
    const bins = []
    let peak = 0

    for (let i = 0; i < channel.length; i += step) {
      let energy = 0
      const end = Math.min(channel.length, i + step)
      for (let j = i; j < end; j += 8) energy += Math.abs(channel[j])
      energy /= Math.max(1, (end - i) / 8)
      bins.push({ time: i / decoded.sampleRate, energy })
      if (energy > peak) peak = energy
    }

    const threshold = peak * 0.42
    const generated = []
    let lastTime = -1
    bins.forEach((bin, index) => {
      if (bin.energy > threshold && bin.time - lastTime > 0.22) {
        generated.push({
          id: `audio-${index}`,
          lane: index % 4,
          time: 1.5 + bin.time,
          hit: false,
        })
        lastTime = bin.time
      }
    })
    const url = URL.createObjectURL(file)
    setLoadedFile(url)
    setTrackName(file.name.replace(/\.[^/.]+$/, ''))
    setNotes(generated)
    notesRef.current = generated
    setAnalysisStatus(`${generated.length} ritim vuruşu algılandı`)
  }

  const handleFile = async (event) => {
    const file = event.target.files?.[0]
    if (!file) return
    try {
      await analyzeAudio(file)
      setScreen('game')
      setScore(0)
      setCombo(0)
      comboRef.current = 0
      setJudgement('ŞARKI BAŞLIYOR')
      startTimeRef.current = performance.now()
    } catch {
      setAnalysisStatus('Dosya çözümlenemedi. MP3 veya WAV seç.')
    }
  }

  useEffect(() => {
    if (screen === 'game' && loadedFile && audioRef.current) {
      audioRef.current.src = loadedFile
      const connect = () => {
        ensureAudio()
        if (!sourceRef.current) {
          sourceRef.current = audioContextRef.current.createMediaElementSource(audioRef.current)
          sourceRef.current.connect(analyserRef.current)
          analyserRef.current.connect(audioContextRef.current.destination)
        }
        audioRef.current.play().catch(() => {})
        startTimeRef.current = performance.now()
      }
      connect()
    }
  }, [ensureAudio, loadedFile, screen])

  const visibleNotes = notes.filter((note) => !note.hit)

  return (
    <main className="game-shell">
      <canvas className="effect-canvas" />
      <header className="topbar">
        <button className="brand" onClick={() => setScreen('menu')} type="button">
          <span className="brand-mark">RA</span>
          <span><small>PROD.</small> RADYO AKIN</span>
        </button>
        <div className="top-actions">
          <button className="youtube-button" type="button" onClick={openYouTube}>YouTube Kanalı</button>
          <button className="icon-button" type="button" onClick={() => setMuted((value) => !value)} aria-label="Sesi aç veya kapat">
            {muted ? '◼' : '♪'}
          </button>
        </div>
      </header>

      {screen === 'menu' ? (
        <section className="menu-screen">
          <div className="menu-title">
            <span className="eyebrow">RADYO AKIN SUNAR</span>
            <h1><span>RİTİM</span> &amp; DARBUKA</h1>
            <p>D - F - J - K tuşlarıyla ritmi yakala.</p>
          </div>

          <div className="mode-grid">
            {Object.entries(MODES).map(([key, item]) => (
              <button className="mode-card" type="button" key={key} onClick={() => startBuiltIn(key)}>
                <span className="mode-icon">{key === 'slow' ? '♩' : key === 'medium' ? '♬' : '♨'}</span>
                <span>
                  <strong>{item.name}</strong>
                  <small>{item.bpm} BPM · Hazır parça</small>
                </span>
                <b>OYNA</b>
              </button>
            ))}
          </div>

          <input ref={fileInputRef} className="file-input" type="file" accept=".mp3,.wav,audio/mpeg,audio/wav" onChange={handleFile} />
          <button className="file-button" type="button" onClick={() => fileInputRef.current?.click()}>
            <span>＋</span>
            <strong>Bilgisayardan MP3 / WAV Seç ve Oyna</strong>
            <small>{analysisStatus || 'Şarkının frekanslarını otomatik ritme dönüştür'}</small>
          </button>
        </section>
      ) : (
        <section className="play-screen">
          <div className="stats">
            <div><small>PUAN</small><strong>{score.toLocaleString('tr-TR')}</strong></div>
            <div className="judgement" key={judgement}>{judgement}</div>
            <div><small>KOMBO</small><strong>x{combo}</strong></div>
          </div>

          <div className="stage">
            <div className="spectral-ring" ref={ringRef}>
              <div className="ring-core"><span>{trackName}</span></div>
            </div>

            <div className="lane-container" ref={laneRef}>
              {LANES.map((lane, laneIndex) => (
                <div className="lane" key={lane.key}>
                  {visibleNotes.filter((note) => note.lane === laneIndex).map((note) => {
                    const elapsed = audioRef.current
                      ? audioRef.current.currentTime
                      : (performance.now() - startTimeRef.current) / 1000
                    const progress = (note.time - elapsed) / 3
                    const y = 104 - progress * 104
                    if (y < -8 || y > 104) return null
                    return (
                      <span
                        className="note"
                        key={note.id}
                        style={{ top: `${y}%`, '--lane': laneIndex }}
                      >
                        <i />
                      </span>
                    )
                  })}
                  <button className="hit-key" type="button" onClick={() => hitLane(laneIndex)}>
                    <small>{lane.tone}</small>
                    <strong>{lane.label}</strong>
                  </button>
                </div>
              ))}
              <div className="hit-line" />
            </div>
          </div>

          <div className="game-footer">
            <button type="button" onClick={() => setScreen('menu')}>← ANA MENÜ</button>
            <span>{trackName}</span>
            <button type="button" onClick={() => fileInputRef.current?.click()}>ŞARKI DEĞİŞTİR</button>
          </div>
          <audio ref={audioRef} />
        </section>
      )}
    </main>
  )
}

export default App
