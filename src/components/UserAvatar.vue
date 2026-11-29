<template>
	<span class="user-avatar">
		<Button icon="pi pi-user" class="p-button-rounded p-button-info" @click="toggle" />
		<Menu ref="menu" :model="items" :popup="true" />
	</span>
</template>

<script>
import Button from 'primevue/button';
import Menu from 'primevue/menu';
import {isAuthEnabled, login, accountUrl} from '../common/auth.js';

export default {
	name: 'UserAvatar',
	components: {
		Button,
		Menu
	},
	props: {
		userInfo: null
	},
	data () {
		return {
			items: []
		}
	},
	created () {
		this.createMenu();
	},
	watch: {
		userInfo: 'createMenu'
	},
	methods: {
		createMenu() {
			this.items = [];
			if (this.userInfo) {
				if (this.userInfo.anonymous) {
					this.items.push({
						label: 'Anonymous user',
						class: 'user-id'
					});
					if (isAuthEnabled()) {
						this.items.push({
							separator: true
						});
						this.items.push({
							label: 'Sign in',
							icon: 'pi pi-fw pi-sign-in',
							command: () => {
								login(true);
							}
						});
					}
				} else {
					this.items.push({
						label: this.userInfo.userId,
						class: 'user-id'
					});
					if (accountUrl()) {
						this.items.push({
							label: 'My account',
							icon: 'pi pi-fw pi-user-edit',
							url: accountUrl()
						});
					}
					if (this.isAdmin()) {
						this.items.push({
							label: 'Administration',
							icon: 'pi pi-fw pi-file-o',
							to: '/admin'
						});
					}
					this.items.push({
						separator: true
					});
					this.items.push({
						label: 'Sign out',
						icon: 'pi pi-fw pi-sign-out',
						command: () => {
							this.$root.apiClient.logout(); // redirects to the identity provider and back
						}
					});
				}
			}
		},
		toggle(event) {
			this.$refs.menu.toggle(event);
		},
		isAdmin() {
			return this.userInfo && this.userInfo.roles && this.userInfo.roles.includes('admin');
		}
	}
}
</script>

<style>
	.p-menu .user-id {
		font-weight: bold;
	}
</style>
