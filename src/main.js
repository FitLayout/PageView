import { createApp } from 'vue';
import App from './App.vue';
import PrimeVue from 'primevue/config';
import ConfirmationService from 'primevue/confirmationservice';
import Tooltip from 'primevue/tooltip';
import ToastService from "primevue/toastservice";
import router from './router';
import { initAuth } from './common/auth.js';

import 'primevue/resources/themes/saga-blue/theme.css';
import 'primevue/resources/primevue.min.css';
import 'primeicons/primeicons.css';
import 'primeflex/primeflex.css';          

// the authentication must be resolved before the app (and its API calls) starts
initAuth().then((returnRoute) => {
	const app = createApp(App);
	app.use(PrimeVue);
	app.use(ConfirmationService);
	app.use(ToastService);
	app.use(router);
	if (returnRoute) {
		router.replace(returnRoute); // back to the route used before the login redirect
	}
	app.directive('tooltip', Tooltip);

	app.mount('#app');
});
