/*
Copyright (C) 2023-2026 QuantumNous

This program is free software: you can redistribute it and/or modify
it under the terms of the GNU Affero General Public License as
published by the Free Software Foundation, either version 3 of the
License, or (at your option) any later version.

This program is distributed in the hope that it will be useful,
but WITHOUT ANY WARRANTY; without even the implied warranty of
MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE. See the
GNU Affero General Public License for more details.

You should have received a copy of the GNU Affero General Public License
along with this program. If not, see <https://www.gnu.org/licenses/>.

For commercial licensing, please contact support@quantumnous.com
*/
import { hydrateRoot } from 'react-dom/client'

import './styles.css'
import { App } from './app'
import { ready } from './i18n'

await ready
const root = document.querySelector('#root')
if (!root) throw new Error('Missing homepage root')
// A cached build can outlive the calendar year used to render it.
const year = root.querySelector('time[data-copyright-year]')
if (year) year.textContent = String(new Date().getFullYear())
hydrateRoot(root, <App />)
