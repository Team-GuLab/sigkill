package com.gulab.sigkillserver.domain.user.dto.rest.request;

import jakarta.validation.constraints.Size;

/**
 * 이용 기록에 남길 기기 정보
 *
 * @param browserId 브라우저 저장소에 둔 임의 ID. 쿠키만 지운 사람을 알아보는 데 쓴다
 * @param screen    화면 크기와 배율. 예: 390x844@3
 */
public record DeviceInfo(
        @Size(max = 36) String browserId,
        @Size(max = 30) String screen,
        @Size(max = 35) String language,
        @Size(max = 50) String timezone
) {
}
