<template>
    <span class="user-avatar">
        <Button icon="pi pi-user" class="p-button-rounded p-button-info" @click="toggle" />
        <Menu ref="menu" :model="items" :popup="true" />
    </span>
</template>

<script lang="ts">
import { defineComponent, inject, type PropType } from 'vue';
import Button from 'primevue/button';
import Menu, { type MenuMethods } from 'primevue/menu';
import type { MenuItem } from 'primevue/menuitem';
import type { FLApiClient, UserInfo } from '@/common/apiclient';
import { isAuthEnabled, login, accountUrl } from '@/common/auth';

interface ComponentData {
    items: MenuItem[];
}

export default defineComponent({
    name: 'UserAvatar',
    components: {
        Button,
        Menu
    },
    setup() {
        return {
            apiClient: inject('apiClient') as FLApiClient
        }
    },
    props: {
        userInfo: {
            type: Object as PropType<UserInfo | null>,
            default: null
        }
    },
    data (): ComponentData {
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
        createMenu(): void {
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
                    const account = accountUrl();
                    if (account) {
                        this.items.push({
                            label: 'My account',
                            icon: 'pi pi-fw pi-user-edit',
                            url: account
                        });
                    }
                    if (this.isAdmin()) {
                        this.items.push({
                            label: 'Administration',
                            icon: 'pi pi-fw pi-file-o',
                            command: () => {
                                this.$router.push('/admin');
                            }
                        });
                    }
                    this.items.push({
                        separator: true
                    });
                    this.items.push({
                        label: 'Sign out',
                        icon: 'pi pi-fw pi-sign-out',
                        command: () => {
                            this.apiClient.logout(); // redirects to the identity provider and back
                        }
                    });
                }
            }
        },
        toggle(event: Event): void {
            (this.$refs.menu as MenuMethods).toggle(event);
        },
        isAdmin(): boolean {
            return !!(this.userInfo && this.userInfo.roles && this.userInfo.roles.includes('admin'));
        }
    }
})
</script>

<style>
    .p-menu .user-id {
        font-weight: bold;
    }
</style>
