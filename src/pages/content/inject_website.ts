async function sendMessage(action: string, args?: undefined) {
    return await browser.runtime.sendMessage({ action: action, args: args })
}

// TODO This is very WIP with much code being stolen from https://github.com/keepassxreboot/keepassxc-browser/blob/develop/keepassxc-browser/content/keepassxc-browser.js#L208

const state = {
}

const _called = {
    automaticRedetectCompleted: false
}

async function initContentScript() {
    try {
        if (!(document.documentElement.ownerDocument.contentType == 'text/html'
            || document.documentElement.ownerDocument.contentType == 'application/xhtml+xml')
        ) {
            return;
        }

        initCredentialFields()

        await kpxcObserverHelper.initObserver();


    } catch (err) {
        console.error('initContentScript error: ' + err);
    }
}

async function initCredentialFields() {
    // Identify all forms in the page
    const formInputs = await identifyFormInputs();

    // Search all remaining inputs from the page, ignore the previous input fields
    const pageInputs = await kpxcFields.getAllPageInputs(formInputs);
    if (formInputs.length === 0 && pageInputs.length === 0) {
        // Run 'redetect_credentials' manually if no fields are found after a page load
        setTimeout(async function() {
            if (_called.automaticRedetectCompleted) {
                return;
            }

            if (kpxc.inputs.length === 0 || kpxc.combinations.length === 0) {
                kpxc.initCredentialFields();
            }
            _called.automaticRedetectCompleted = true;
        }, 2000);

        return;
    }

    // Combine inputs
    kpxc.inputs = [ ...formInputs, ...pageInputs ];

    // Combinations are already saved when identifying fields
    if (kpxc.combinations.length === 0) {
        sendMessage('show_default_browseraction');
        return;
    }

    await kpxcIcons.initIcons(kpxc.combinations);

    if (kpxc.databaseState === DatabaseState.UNLOCKED) {
        await kpxc.retrieveCredentials();
    }
};

async function identifyFormInputs() {
    const forms = [];
    const documentForms = document.forms; // Cache the value just in case
    // Used for overlay security detection
    kpxcFields.discoverOverlays();

    for (const form of documentForms) {
        if (!kpxcFields.isVisible(form)) {
            continue;
        }

        if (kpxcFields.isSearchForm(form)) {
            continue;
        }

        forms.push(form);
    }

    // Identify input fields in the saved forms
    const inputs = [];
    for (const form of forms) {
        const formInputs = kpxcObserverHelper.getInputs(form);
        for (const f of formInputs) {
            inputs.push(f);
        }
    }

    await kpxc.initCombinations(inputs);
    return inputs;
};


if (document.readyState === 'complete' || (document.readyState !== 'loading' && !document.documentElement.doScroll)) {
    initContentScript();
} else {
    document.addEventListener('DOMContentLoaded', initContentScript);
}