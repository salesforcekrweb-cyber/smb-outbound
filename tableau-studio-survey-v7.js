(function () {
  var GAS_URL = 'https://script.google.com/macros/s/AKfycby3vP2b3iLnQC9dw0PsCl4ogeufwDBCU2eqEJaODNToNFjHc0kRUHZGo6sDVAOXGPHd/exec';
  var isSent = false;
  var capturedEmail = '';
  var offerClicked = false;
  var isKnownVisitorMode = false;

  function isValidEmail(val) {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val);
  }

  // 1) 일반 폼일 때 고객이 입력하는 이메일 실시간 캡처
  function captureEmailFromEvent(e) {
    var path = e.composedPath ? e.composedPath() : [e.target];
    var el = path[0];
    if (!el || el.tagName !== 'INPUT') return;

    var val = (el.value || '').trim();
    var meta = (
      (el.type || '') + ' ' +
      (el.name || '') + ' ' +
      (el.id || '') + ' ' +
      (el.getAttribute('aria-label') || '')
    ).toLowerCase();

    if (meta.indexOf('email') !== -1 || meta.indexOf('이메일') !== -1 || isValidEmail(val)) {
      if (isValidEmail(val)) {
        capturedEmail = val;
      }
    }
  }

  document.addEventListener('input', captureEmailFromEvent, true);
  document.addEventListener('change', captureEmailFromEvent, true);

  // 2) Shadow DOM 내부 이메일 입력란 탐색
  function hasEmailInputInOffer(root) {
    if (!root) return false;
    var inputs = root.querySelectorAll ? root.querySelectorAll('input') : [];
    for (var i = 0; i < inputs.length; i++) {
      var type = (inputs[i].type || '').toLowerCase();
      if (type !== 'hidden' && type !== 'submit' && type !== 'checkbox') {
        return true;
      }
    }
    var all = root.querySelectorAll ? root.querySelectorAll('*') : [];
    for (var j = 0; j < all.length; j++) {
      if (all[j].shadowRoot && hasEmailInputInOffer(all[j].shadowRoot)) {
        return true;
      }
    }
    return false;
  }

  function findEmailDeep(root) {
    if (!root) return '';
    var inputs = root.querySelectorAll ? root.querySelectorAll('input') : [];
    for (var i = 0; i < inputs.length; i++) {
      var val = (inputs[i].value || '').trim();
      if (isValidEmail(val)) return val;
    }
    var all = root.querySelectorAll ? root.querySelectorAll('*') : [];
    for (var j = 0; j < all.length; j++) {
      if (all[j].shadowRoot) {
        var found = findEmailDeep(all[j].shadowRoot);
        if (found) return found;
      }
    }
    return '';
  }

  // 3) '버튼만 보이는 상태' 감지 후 이메일 입력칸 1개 동적 생성
  function injectFallbackEmailBox() {
    if (document.getElementById('tsFallbackEmailBox')) return;
    var nextStep = document.querySelector('.ts-survey-next-step');
    if (!nextStep) return;

    isKnownVisitorMode = true;

    // 하단 안내 문구도 자연스럽게 변경
    nextStep.innerHTML =
      '<div id="tsFallbackEmailBox" style="text-align:left;">' +
        '<label for="tsFallbackEmailInput" style="display:block;font-size:15px;font-weight:700;color:#032d60;margin-bottom:6px;">' +
          '☕ 커피쿠폰 수령을 위한 이메일 주소 <span style="color:#ba0517;">*</span>' +
        '</label>' +
        '<p style="margin:0 0 10px;font-size:13px;color:#54698d;">' +
          '기존 방문 이력이 확인되어 아래 기본 정보 입력이 생략되었습니다. 쿠폰 발송을 위해 이메일만 입력 후 <strong>‘설문 제출하기’</strong>를 눌러주세요.' +
        '</p>' +
        '<input type="email" id="tsFallbackEmailInput" placeholder="업무용 이메일 주소를 입력해주세요 (예: name@company.com)" ' +
          'style="width:100%;padding:12px 14px;font-size:15px;border:1.5px solid #0176d3;border-radius:8px;background:#ffffff;color:#181818;box-sizing:border-box;outline:none;" />' +
        '<p id="tsFallbackEmailError" style="display:none;margin:6px 0 0;font-size:13px;color:#ba0517;font-weight:600;">' +
          '유효한 이메일 주소를 입력해주세요.' +
        '</p>' +
      '</div>';

    var inputEl = document.getElementById('tsFallbackEmailInput');
    var errEl = document.getElementById('tsFallbackEmailError');
    if (inputEl) {
      inputEl.addEventListener('input', function () {
        var val = inputEl.value.trim();
        if (isValidEmail(val)) {
          capturedEmail = val;
          if (errEl) errEl.style.display = 'none';
          inputEl.style.borderColor = '#0176d3';
        }
      });
    }
  }

  // sf-offer 렌더링 완료 후 버튼만 있는지 주기적으로 체크 (최대 10초)
  function watchOfferState() {
    var attempts = 0;
    var timer = setInterval(function () {
      attempts++;
      var sfOffer = document.querySelector('sf-offer');
      var isLoaded = sfOffer && !sfOffer.classList.contains('hidden') && sfOffer.offsetHeight > 0;

      if (isLoaded) {
        var height = sfOffer.offsetHeight;
        var hasInputs = hasEmailInputInOffer(sfOffer.shadowRoot || sfOffer);

        // 폼 높이가 260px 미만이고 내부 입력창이 없으면 '버튼만 노출된 상태'로 판정
        if (height < 260 && !hasInputs) {
          injectFallbackEmailBox();
        }
        clearInterval(timer);
      } else if (attempts > 25) {
        clearInterval(timer);
      }
    }, 400);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', watchOfferState);
  } else {
    watchOfferState();
  }

  function getCheckedValues(name, otherInputName) {
    var checked = Array.prototype.slice.call(
      document.querySelectorAll('#tsSurveyForm input[name="' + name + '"]:checked')
    );
    return checked
      .map(function (el) {
        if (el.value === '기타' && otherInputName) {
          var otherEl = document.querySelector('#tsSurveyForm input[name="' + otherInputName + '"]');
          var otherText = otherEl ? otherEl.value.trim() : '';
          return otherText ? '기타(' + otherText + ')' : '기타';
        }
        return el.value;
      })
      .join(', ');
  }

  function getRadioValue(name, otherInputName) {
    var selected = document.querySelector('#tsSurveyForm input[name="' + name + '"]:checked');
    if (!selected) return '';
    if (selected.value === '기타' && otherInputName) {
      var otherEl = document.querySelector('#tsSurveyForm input[name="' + otherInputName + '"]');
      var otherText = otherEl ? otherEl.value.trim() : '';
      return otherText ? '기타(' + otherText + ')' : '기타';
    }
    return selected.value;
  }

  function getFinalEmail() {
    var fallbackInput = document.getElementById('tsFallbackEmailInput');
    if (fallbackInput && isValidEmail(fallbackInput.value.trim())) {
      return fallbackInput.value.trim();
    }
    var sfOffer = document.querySelector('sf-offer');
    return capturedEmail || (sfOffer ? findEmailDeep(sfOffer.shadowRoot || sfOffer) : '');
  }

  // 4) 구글 시트 전송
  function sendSurveyToSheet() {
    if (isSent || !GAS_URL) return;

    var payload = {
      email: getFinalEmail(),
      q1: getCheckedValues('q1_data_domain[]', 'q1_data_domain_other'),
      q2: getCheckedValues('q2_pain_points[]', 'q2_pain_points_other'),
      q3: getRadioValue('q3_token_mgmt', 'q3_token_mgmt_other'),
      q4: getRadioValue('q4_live_demo', null)
    };

    if (!payload.q1 && !payload.q2 && !payload.q3 && !payload.q4) return;

    isSent = true;
    var bodyStr = JSON.stringify(payload);

    if (navigator.sendBeacon) {
      var blob = new Blob([bodyStr], { type: 'text/plain;charset=utf-8' });
      if (navigator.sendBeacon(GAS_URL, blob)) return;
    }

    fetch(GAS_URL, {
      method: 'POST',
      mode: 'no-cors',
      keepalive: true,
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: bodyStr
    }).catch(function () {
      isSent = false;
    });
  }

  // '기타' 입력 시 자동 체크
  document.addEventListener('input', function (e) {
    if (e.target && e.target.classList.contains('ts-survey-other-input')) {
      var option = e.target.closest('.ts-survey-option--other');
      var control = option ? option.querySelector('input[type="checkbox"], input[type="radio"]') : null;
      if (control && e.target.value.trim() !== '') {
        control.checked = true;
      }
    }
  });

  // 5) 제출 버튼 클릭 감지 + 버튼만 있는 상태일 때 이메일 필수 검증
  document.addEventListener(
    'click',
    function (e) {
      var path = e.composedPath ? e.composedPath() : [e.target];
      var clickedInsideOffer = false;
      var isSubmitTriggered = false;

      for (var i = 0; i < path.length; i++) {
        var node = path[i];
        if (!node || !node.tagName) continue;

        var tag = node.tagName.toLowerCase();
        if (tag === 'sf-offer' || (node.classList && node.classList.contains('offer--blade'))) {
          clickedInsideOffer = true;
        }

        var text = (node.textContent || '').trim();
        var ariaLabel = node.getAttribute ? (node.getAttribute('aria-label') || '') : '';
        var type = node.getAttribute ? (node.getAttribute('type') || '') : '';
        var role = node.getAttribute ? (node.getAttribute('role') || '') : '';

        var isButtonLike =
          tag === 'button' ||
          tag === 'input' ||
          tag === 'a' ||
          tag.indexOf('button') !== -1 ||
          role === 'button';

        var isSubmitText =
          (text.length > 0 && text.length < 30 && text.indexOf('설문 제출하기') !== -1) ||
          ariaLabel.indexOf('설문 제출하기') !== -1 ||
          type === 'submit';

        if (isButtonLike && isSubmitText) {
          isSubmitTriggered = true;
          break;
        }
      }

      if (!isSubmitTriggered && clickedInsideOffer) {
        var sfOffer = document.querySelector('sf-offer');
        if (sfOffer && sfOffer.offsetHeight > 0 && sfOffer.offsetHeight < 260) {
          isSubmitTriggered = true;
        }
      }

      if (isSubmitTriggered) {
        // 버튼만 보이는 모드인데 이메일을 아직 안 적었으면 제출을 잠시 막고 입력창으로 포커스
        if (isKnownVisitorMode) {
          var fallbackInput = document.getElementById('tsFallbackEmailInput');
          var errEl = document.getElementById('tsFallbackEmailError');
          var val = fallbackInput ? fallbackInput.value.trim() : '';

          if (!isValidEmail(val)) {
            e.preventDefault();
            e.stopPropagation();
            if (errEl) errEl.style.display = 'block';
            if (fallbackInput) {
              fallbackInput.style.borderColor = '#ba0517';
              fallbackInput.focus();
              fallbackInput.scrollIntoView({ behavior: 'smooth', block: 'center' });
            }
            return;
          }
        }

        offerClicked = true;
        sendSurveyToSheet();
      }
    },
    true
  );

  window.addEventListener('pagehide', function () {
    if (offerClicked && !isSent) {
      sendSurveyToSheet();
    }
  });
})();