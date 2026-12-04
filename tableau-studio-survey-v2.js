(function () {
  var GAS_URL = 'YOUR_GOOGLE_SCRIPT_WEB_APP_URL'; // 1단계에서 복사한 웹 앱 URL 입력
  var isSent = false;

  // 1) URL 파라미터에서 식별값 추출 (?email=..., ?uid=..., ?id=...)
  function getUrlIdentifier() {
    try {
      var params = new URLSearchParams(window.location.search);
      return params.get('email') || params.get('uid') || params.get('id') || '';
    } catch (e) {
      return '';
    }
  }

  // 2) sf-offer 폼 내 이메일 값 탐색 (접근 가능한 경우)
  function getOfferEmail() {
    var sfOffer = document.querySelector('sf-offer');
    if (!sfOffer) return '';
    var root = sfOffer.shadowRoot || sfOffer;
    var emailInput = root.querySelector('input[type="email"], input[name="email"], input[id*="email"]');
    return emailInput ? emailInput.value.trim() : '';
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

  function sendSurveyToSheet() {
    if (isSent || !GAS_URL || GAS_URL === 'YOUR_GOOGLE_SCRIPT_WEB_APP_URL') return;

    var payload = {
      email: getUrlIdentifier() || getOfferEmail(), // URL 파라미터 우선, 없으면 폼 탐색
      q1: getCheckedValues('q1_data_domain[]', 'q1_data_domain_other'),
      q2: getCheckedValues('q2_pain_points[]', 'q2_pain_points_other'),
      q3: getRadioValue('q3_token_mgmt', 'q3_token_mgmt_other'),
      q4: getRadioValue('q4_live_demo', null)
    };

    if (!payload.q1 && !payload.q2 && !payload.q3 && !payload.q4) return;

    isSent = true;

    fetch(GAS_URL, {
      method: 'POST',
      mode: 'no-cors',
      keepalive: true,
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(payload)
    }).catch(function () {
      isSent = false;
    });
  }

  document.addEventListener('input', function (e) {
    if (e.target && e.target.classList.contains('ts-survey-other-input')) {
      var option = e.target.closest('.ts-survey-option--other');
      var control = option ? option.querySelector('input[type="checkbox"], input[type="radio"]') : null;
      if (control && e.target.value.trim() !== '') {
        control.checked = true;
      }
    }
  });

  document.addEventListener(
    'click',
    function (e) {
      var path = e.composedPath ? e.composedPath() : [e.target];
      for (var i = 0; i < path.length; i++) {
        var node = path[i];
        if (!node || !node.tagName) continue;
        var tag = node.tagName.toLowerCase();
        var text = (node.textContent || '').trim();
        var type = node.getAttribute ? node.getAttribute('type') : '';

        if ((tag === 'button' || tag === 'input') && (type === 'submit' || text.indexOf('설문 제출하기') !== -1)) {
          sendSurveyToSheet();
          break;
        }
      }
    },
    true
  );
})();