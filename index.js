import { registerRootComponent } from "expo";
import { installWebAlert } from "./src/application/webAlert";
import App from "./App";

installWebAlert();
registerRootComponent(App);
