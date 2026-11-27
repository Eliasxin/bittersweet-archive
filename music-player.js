
/* ==========================================
   FIRST NOTE OF LOVE ♪
   Reader Music Player V2
   ========================================== */

(() => {
  "use strict";

  let player = null;
  let articleId = null;
  let activeVideoId = null;
  let loopEnabled = true;
  let generation = 0;
  let apiPromise = null;

  function loadYouTubeAPI() {
    if (window.YT && window.YT.Player) {
      return Promise.resolve(window.YT);
    }

    if (apiPromise) return apiPromise;

    apiPromise = new Promise((resolve, reject) => {
      const previous = window.onYouTubeIframeAPIReady;

      const timer = setTimeout(() => {
        apiPromise = null;
        reject(new Error("YouTube API 載入逾時"));
      }, 15000);

      window.onYouTubeIframeAPIReady = () => {
        clearTimeout(timer);

        if (typeof previous === "function") {
          previous();
        }

        resolve(window.YT);
      };

      if (!document.querySelector(
        'script[src="https://www.youtube.com/iframe_api"]'
      )) {
        const script = document.createElement("script");

        script.src = "https://www.youtube.com/iframe_api";
        script.async = true;

        script.onerror = () => {
          clearTimeout(timer);
          apiPromise = null;
          script.remove();
          reject(new Error("無法載入 YouTube API"));
        };

        document.head.appendChild(script);
      }
    });

    return apiPromise;
  }

  function setStatus(message) {
    const status = document.getElementById("readerMusicStatus");

    if (status) {
      status.textContent = message;
    }
  }

  function updateLoopButton() {
    const button = document.getElementById("readerMusicLoop");

    if (!button) return;

    button.classList.toggle("is-active", loopEnabled);

    button.setAttribute(
      "aria-pressed",
      String(loopEnabled)
    );

    button.textContent = loopEnabled
      ? "↻ 循環：開"
      : "↻ 循環：關";
  }

  function stop() {
    generation++;

    const oldPlayer = player;
    player = null;
    activeVideoId = null;

    if (oldPlayer) {
      try {
        oldPlayer.destroy();
      } catch (error) {
        console.warn(error);
      }
    }

    const frame = document.getElementById("readerMusicFrame");

    if (frame) {
      frame.replaceChildren();
    }

    setStatus("音樂已停止");
  }

  function enterArticle(id) {
    stop();

    articleId = String(id);
    loopEnabled = true;

    updateLoopButton();
    setStatus("等待播放");
  }

  function leaveArticle() {
    articleId = null;
    stop();
  }

  async function play(videoId) {
    if (articleId === null) return;

    if (!/^[a-zA-Z0-9_-]{11}$/.test(videoId)) {
      setStatus("無效的音樂連結");
      return;
    }

    stop();

    const currentGeneration = generation;
    activeVideoId = videoId;

    setStatus("正在載入音樂…");

    try {
      const YT = await loadYouTubeAPI();

      if (
        currentGeneration !== generation ||
        articleId === null
      ) {
        return;
      }

      const frame = document.getElementById("readerMusicFrame");

      if (!frame) {
        throw new Error("找不到播放器容器");
      }

      const iframe = document.createElement("iframe");

      iframe.src =
        "https://www.youtube-nocookie.com/embed/" +
        videoId +
        "?enablejsapi=1" +
        "&playsinline=1" +
        "&autoplay=1" +
        "&rel=0" +
        "&origin=" +
        encodeURIComponent(window.location.origin);

      iframe.title = "First Note of Love 官方原聲帶";
      iframe.allow = "autoplay; encrypted-media; fullscreen";
      iframe.allowFullscreen = true;

      frame.replaceChildren(iframe);

      player = new YT.Player(iframe, {
        events: {
          onReady(event) {
            if (currentGeneration !== generation) return;

            event.target.playVideo();
            setStatus("音樂已就緒");
          },

          onStateChange(event) {
            if (
              currentGeneration !== generation ||
              articleId === null
            ) {
              return;
            }

            switch (event.data) {
              case YT.PlayerState.PLAYING:
                setStatus("♫ 音樂播放中");
                break;

              case YT.PlayerState.PAUSED:
                setStatus("音樂已暫停");
                break;

              case YT.PlayerState.BUFFERING:
                setStatus("音樂載入中…");
                break;

              case YT.PlayerState.ENDED:
                if (loopEnabled) {
                  event.target.seekTo(0, true);
                  event.target.playVideo();
                  setStatus("♫ 循環播放中");
                } else {
                  setStatus("播放完畢");
                }
                break;
            }
          },

          onAutoplayBlocked() {
            setStatus("請點擊影片上的播放按鈕");
          },

          onError() {
            setStatus("音樂無法播放，請使用 YouTube 連結");
          }
        }
      });

    } catch (error) {
      if (currentGeneration !== generation) return;

      console.error(error);
      setStatus("音樂載入失敗，請重新播放");
    }
  }

  function pause() {
    if (!player) return;

    if (typeof player.pauseVideo === "function") {
      player.pauseVideo();
    }
  }

  function resume() {
    if (!player || articleId === null) return;

    if (typeof player.playVideo === "function") {
      player.playVideo();
    }
  }

  function toggleLoop() {
    loopEnabled = !loopEnabled;
    updateLoopButton();
  }

  function finishReading() {
    stop();
    setStatus("閱讀完畢・音樂已停止");
  }

  function bindControls() {
    const controls = {
      readerMusicPause: pause,
      readerMusicResume: resume,
      readerMusicStop: stop,
      readerMusicLoop: toggleLoop,
      readerFinishReading: finishReading
    };

    Object.entries(controls).forEach(([id, handler]) => {
      const button = document.getElementById(id);

      if (button) {
        button.addEventListener("click", handler);
      }
    });

    updateLoopButton();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", bindControls);
  } else {
    bindControls();
  }

  window.addEventListener("pagehide", leaveArticle);

  window.ReaderMusic = {
    enterArticle,
    leaveArticle,
    play,
    pause,
    resume,
    stop,
    toggleLoop,
    finishReading
  };
})();
