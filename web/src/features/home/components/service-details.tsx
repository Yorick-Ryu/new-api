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
import { useTranslation } from 'react-i18next'

export function ServiceDetails() {
  const { t } = useTranslation()
  return (
    <div className='service-body'>
      <section
        className='service-region'
        aria-labelledby='service-region-title'
      >
        <div className='service-region-heading'>
          <h3 id='service-region-title'>{t('Service region and audience')}</h3>
        </div>
        <p>
          {t('This service is')}
          <strong>{t('only for users outside mainland China')}</strong>
          {t('and provides research and learning assistance.')}
        </p>
        <p className='service-region-note'>
          {t(
            'Before use, confirm that local laws and the relevant model service terms permit the service.'
          )}
        </p>
      </section>
      <div className='service-principles'>
        <section className='service-principle'>
          <span className='service-index' aria-hidden='true'>
            01
          </span>
          <div>
            <h3>{t('For research and learning assistance')}</h3>
            <p>
              {t(
                'Supports literature organization, academic expression, debugging and data analysis. Follow academic standards. Do not use it for ghostwriting, data fabrication or illegal activities.'
              )}
            </p>
          </div>
        </section>
        <section className='service-principle'>
          <span className='service-index' aria-hidden='true'>
            02
          </span>
          <div>
            <h3>{t('Verify output independently')}</h3>
            <p>
              {t(
                'AI output may contain errors, omissions or fabricated citations. It is not professional advice or a research conclusion. Verify facts, citations, code and data, and take responsibility for your final use and publications.'
              )}
            </p>
          </div>
        </section>
        <section className='service-principle'>
          <span className='service-index' aria-hidden='true'>
            03
          </span>
          <div>
            <h3>{t('Protect research materials')}</h3>
            <p>
              {t(
                'Do not submit state secrets, unauthorized personal information, confidential research or other material you are not entitled to process. Obtain permission and anonymize material before uploading.'
              )}
            </p>
          </div>
        </section>
      </div>
      <div className='service-disclaimer'>
        <h3>{t('Responsibility statement')}</h3>
        <p>
          {t(
            'We provide AI tool access, setup guidance and support, without guaranteeing output accuracy, completeness or specific research outcomes. This notice does not exclude or limit our legal responsibilities.'
          )}
        </p>
      </div>
    </div>
  )
}
