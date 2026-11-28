package com.p02.training.repository;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.p02.training.dto.request.AttendanceItemRequest;
import com.p02.training.dto.request.ReasonRequest;
import com.p02.training.dto.request.ResultItemRequest;
import com.p02.training.dto.request.UpdateAttendanceRequest;
import com.p02.training.dto.request.UpdateResultsRequest;
import com.p02.training.entity.ClassOffering;
import com.p02.training.entity.Instructor;
import com.p02.training.entity.Session;
import com.p02.training.entity.Student;
import com.p02.training.entity.User;
import com.p02.training.entity.enums.AttendanceStatus;
import com.p02.training.entity.enums.ClassStatus;
import com.p02.training.entity.enums.GradingStatus;
import com.p02.training.entity.enums.UserRole;
import com.p02.training.exception.ApiException;
import com.p02.training.security.AuthenticatedUser;
import com.p02.training.service.AttendanceService;
import com.p02.training.service.ResultConfirmationService;
import com.p02.training.service.ResultService;
import java.math.BigDecimal;
import java.time.Clock;
import java.time.LocalDate;
import java.util.List;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;

class VersionTransitionIntegrationTest extends RepositoryTestSupport {

    private static final ReasonRequest REASON = new ReasonRequest("Review fixture requires correction");

    @Autowired
    private AttendanceService attendance;

    @Autowired
    private ResultService results;

    @Autowired
    private ResultConfirmationService confirmation;

    @Autowired
    private Clock clock;

    private ClassOffering offering;
    private Session lesson;
    private Student student;
    private AuthenticatedUser admin;
    private AuthenticatedUser instructor;

    @BeforeEach
    void prepareClass() {
        User adminAccount = data.user(UserRole.TRAINING_ADMIN);
        Instructor teacher = data.instructor();
        admin = actor(adminAccount);
        instructor = actor(teacher.getUser());
        offering = data.classWithStatus(ClassStatus.IN_PROGRESS, teacher, adminAccount);
        lesson = data.session(offering, data.room(30), LocalDate.now(clock), 9, 11);
        student = data.student();
        data.enrollment(student, offering);
        offering.setEnrolledCount(1);
        entityManager.flush();
    }

    @Test
    void attendanceLockAndUnlockInvalidateEarlierVersions() {
        Long id = lesson.getId();
        assertThat(attendance.updateAttendance(id, marks(0), instructor).version()).isEqualTo(1);
        assertThat(attendance.lockSession(id, instructor).version()).isEqualTo(2);
        assertThat(attendance.unlockSession(id, REASON, admin).version()).isEqualTo(3);
        assertThat(attendance.unlockSession(id, REASON, admin).version()).isEqualTo(3);

        assertThatThrownBy(() -> attendance.updateAttendance(id, marks(1), instructor))
                .isInstanceOfSatisfying(ApiException.class, error -> assertThat(error.code())
                        .isEqualTo("VERSION_CONFLICT"));
        assertThat(attendance.getAttendance(id, admin).version()).isEqualTo(3);
    }

    @Test
    void gradingTransitionsAdvanceVersionOnceAndRejectOldEdits() {
        Long id = offering.getId();
        assertThat(results.updateResults(id, grades(0), instructor).version()).isEqualTo(1);
        assertThat(results.submit(id, instructor).version()).isEqualTo(2);
        confirmation.returnResults(id, REASON, admin);
        assertThat(results.getResults(id, admin).version()).isEqualTo(3);

        assertThatThrownBy(() -> results.updateResults(id, grades(1), instructor))
                .isInstanceOfSatisfying(ApiException.class, error -> assertThat(error.code())
                        .isEqualTo("VERSION_CONFLICT"));
        assertThat(results.getResults(id, admin).version()).isEqualTo(3);
    }

    @Test
    void confirmationAdvancesVersionAndRejectedRepeatKeepsIt() {
        Long id = offering.getId();
        attendance.updateAttendance(lesson.getId(), marks(0), instructor);
        attendance.lockSession(lesson.getId(), instructor);
        results.updateResults(id, grades(0), instructor);
        results.submit(id, instructor);

        confirmation.confirm(id, admin);
        var confirmed = results.getResults(id, admin);
        assertThat(confirmed.gradingStatus()).isEqualTo(GradingStatus.CONFIRMED);
        assertThat(confirmed.version()).isEqualTo(3);
        assertThatThrownBy(() -> confirmation.confirm(id, admin)).isInstanceOf(ApiException.class);
        assertThat(results.getResults(id, admin).version()).isEqualTo(3);
    }

    @Test
    void rejectionBeforeMarkingOrSubmissionDoesNotAdvanceVersions() {
        assertThatThrownBy(() -> attendance.lockSession(lesson.getId(), instructor))
                .isInstanceOfSatisfying(ApiException.class, error -> assertThat(error.code())
                        .isEqualTo("ATTENDANCE_INCOMPLETE"));
        assertThat(attendance.getAttendance(lesson.getId(), admin).version()).isZero();

        assertThatThrownBy(() -> results.submit(offering.getId(), instructor)).isInstanceOf(ApiException.class);
        assertThat(results.getResults(offering.getId(), admin).version()).isZero();
    }

    private UpdateAttendanceRequest marks(int version) {
        return new UpdateAttendanceRequest(version,
                List.of(new AttendanceItemRequest(student.getId(), AttendanceStatus.PRESENT, null)));
    }

    private UpdateResultsRequest grades(int version) {
        return new UpdateResultsRequest(version,
                List.of(new ResultItemRequest(student.getId(), BigDecimal.TEN, BigDecimal.TEN, null)));
    }

    private static AuthenticatedUser actor(User account) {
        return new AuthenticatedUser(account.getId(), account.getUsername(), account.getFullName(), account.getRole());
    }
}
