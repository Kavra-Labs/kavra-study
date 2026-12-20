// Google Analytics runs only after the visitor says yes. Until then nothing is
// loaded from Google and no cookie is set.
(function () {
  var id = "{{gaId}}";
  var key = "analytics-consent";

  function read() { try { return localStorage.getItem(key); } catch (e) { return null; } }
  function save(v) { try { localStorage.setItem(key, v); } catch (e) {} }

  function load() {
    if (window.gtag || location.hostname !== "kavralabs.app") return;
    window.dataLayer = window.dataLayer || [];
    window.gtag = function () { window.dataLayer.push(arguments); };
    window.gtag("js", new Date());
    window.gtag("config", id);
    var s = document.createElement("script");
    s.async = true;
    s.src = "https://www.googletagmanager.com/gtag/js?id=" + id;
    document.head.appendChild(s);
  }

  function clearCookies() {
    document.cookie.split(";").forEach(function (c) {
      var name = c.split("=")[0].trim();
      if (name.indexOf("_ga") === 0) {
        document.cookie = name + "=; Max-Age=0; path=/; domain=." + location.hostname;
        document.cookie = name + "=; Max-Age=0; path=/";
      }
    });
  }

  function ask() {
    if (document.querySelector(".consent")) return;
    var box = document.createElement("div");
    box.className = "consent";
    box.setAttribute("role", "dialog");
    box.setAttribute("aria-label", "Cookies");
    box.innerHTML =
      '<p>We’d like to use Google Analytics cookies to see how the site is used. <a href="/privacy#cookies">Privacy</a></p>' +
      '<div><button type="button" data-v="no">Decline</button><button type="button" data-v="yes">Accept</button></div>';
    box.addEventListener("click", function (e) {
      var v = e.target.getAttribute && e.target.getAttribute("data-v");
      if (!v) return;
      var before = read();
      save(v);
      box.remove();
      if (v === "yes") load();
      else if (before === "yes") { clearCookies(); location.reload(); }
    });
    document.body.appendChild(box);
  }

  document.addEventListener("click", function (e) {
    if (e.target.closest && e.target.closest("[data-cookie-settings]")) {
      e.preventDefault();
      ask();
    }
  });

  if (read() === "yes") load();
  else if (read() !== "no") ask();
})();
