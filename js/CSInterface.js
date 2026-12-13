/*
 * CSInterface.js v9.0
 * Adobe CEP Interface Library
 * Provides communication between HTML Panel (JS) and host application (JSX)
 */

(function () {
    var csInterface;

    function CSInterface() {
        this.hostEnvironment = JSON.parse(window.__adobe_cep__.getHostEnvironment());
    }

    CSInterface.prototype.getSystemPath = function (pathType) {
        return window.__adobe_cep__.getSystemPath(pathType);
    };

    CSInterface.prototype.evalScript = function (script, callback) {
        if (callback === null || callback === undefined) {
            window.__adobe_cep__.evalScript(script);
        } else {
            window.__adobe_cep__.evalScript(script, callback);
        }
    };

    CSInterface.prototype.openURLInDefaultBrowser = function (url) {
        window.__adobe_cep__.openURLInDefaultBrowser(url);
    };

    CSInterface.prototype.getHostEnvironment = function () {
        return JSON.parse(window.__adobe_cep__.getHostEnvironment());
    };

    CSInterface.prototype.dispatchEvent = function (event) {
        if (typeof event.data == "object") {
            event.data = JSON.stringify(event.data);
        }
        window.__adobe_cep__.dispatchEvent(event);
    };

    CSInterface.prototype.addEventListener = function (type, listener, obj) {
        window.__adobe_cep__.addEventListener(type, listener, obj);
    };

    CSInterface.prototype.removeEventListener = function (type, listener, obj) {
        window.__adobe_cep__.removeEventListener(type, listener, obj);
    };

    CSInterface.prototype.requestOpenExtension = function (extensionId, params) {
        window.__adobe_cep__.requestOpenExtension(extensionId, params);
    };

    CSInterface.prototype.getExtensions = function (callback) {
        window.__adobe_cep__.getExtensions(callback);
    };

    window.CSInterface = CSInterface;

    // System path constants
    window.SystemPath = {
        USER_DATA: "userData",
        COMMON_FILES: "commonFiles",
        MY_DOCUMENTS: "myDocuments",
        APPLICATION: "application",
        EXTENSION: "extension"
    };

    // Event wrapper
    function CSEvent(type, scope, appId, extensionId) {
        this.type = type;
        this.scope = scope;
        this.appId = appId;
        this.extensionId = extensionId;
        this.data = "";
    }

    window.CSEvent = CSEvent;

})();
