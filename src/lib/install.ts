/** Native apps are already installed. */
export const canPromptInstall = () => false;
export const promptInstall = async () => false;
export const onInstallAvailable = (_cb: () => void) => () => {};
export const isStandalone = () => true;
export const isIOS = () => false;
