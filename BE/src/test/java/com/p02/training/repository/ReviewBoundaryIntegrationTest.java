package com.p02.training.repository;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.argThat;
import static org.mockito.Mockito.doThrow;

import com.p02.training.dto.request.EnrollRequest;
import com.p02.training.dto.request.ResultItemRequest;
import com.p02.training.dto.request.UpdateResultsRequest;
import com.p02.training.entity.ClassOffering;
import com.p02.training.entity.Course;
import com.p02.training.entity.Enrollment;
import com.p02.training.entity.Instructor;
import com.p02.training.entity.Student;
import com.p02.training.entity.User;
import com.p02.training.entity.enums.ClassStatus;
import com.p02.training.entity.enums.EnrollmentStatus;
import com.p02.training.entity.enums.ScoreType;
import com.p02.training.entity.enums.UserRole;
import com.p02.training.exception.ApiException;
import com.p02.training.security.AuthenticatedUser;
import com.p02.training.service.EnrollmentService;
import com.p02.training.service.ResultService;
import java.math.BigDecimal;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Primary;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.test.context.bean.override.mockito.MockitoSpyBean;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;

class ReviewBoundaryIntegrationTest extends RepositoryTestSupport {

    private static final Instant NOW = Instant.parse("2030-01-09T03:00:00Z");
    private static final Clock FIXED_CLOCK = Clock.fixed(NOW, ZoneId.of("Asia/Ho_Chi_Minh"));

    @TestConfiguration
    static class BoundaryClockConfig {

        @Bean
        @Primary
        Clock reviewClock() {
            return FIXED_CLOCK;
        }
    }

    @Autowired
    private EnrollmentService enrollments;

    @Autowired
    private ResultService results;

    @Autowired
    private TransactionTemplate transactions;

    @Autowired
    private AssessmentResultRepository assessments;

    @MockitoSpyBean
    private GradeAuditLogRepository gradeAudit;

    @Test
    void cancelAtTheExactDeadline() {
        ClassOffering offering = openClass(NOW);
        Student student = data.student();
        Enrollment enrollment = enrolled(student, offering);

        var cancelled = enrollments.cancel(enrollment.getId(), actor(student.getUser()));

        assertThat(cancelled.status()).isEqualTo(EnrollmentStatus.CANCELLED);
        assertThat(enrollment.getCancelledAt()).isEqualTo(NOW);
        assertThat(offering.getEnrolledCount()).isZero();
    }

    @Test
    void rejectsCancellationAfterTheDeadlineWithoutReleasingTheSeat() {
        ClassOffering offering = openClass(NOW.minusSeconds(1));
        Student student = data.student();
        Enrollment enrollment = enrolled(student, offering);

        assertThatThrownBy(() -> enrollments.cancel(enrollment.getId(), actor(student.getUser())))
                .isInstanceOfSatisfying(ApiException.class, error -> assertThat(error.code())
                        .isEqualTo("CANCEL_DEADLINE_PASSED"));

        assertThat(enrollment.getCancelledAt()).isNull();
        assertThat(offering.getEnrolledCount()).isEqualTo(1);
    }

    @Test
    void rejectsEnrollmentOnTheVietnamBusinessStartDate() {
        ClassOffering offering = openClass(NOW.minusSeconds(1));
        offering.setStartDate(LocalDate.now(FIXED_CLOCK));
        Student student = data.student();
        entityManager.flush();

        assertThatThrownBy(() -> enrollments.enroll(new EnrollRequest(offering.getId()), actor(student.getUser())))
                .isInstanceOfSatisfying(ApiException.class, error -> assertThat(error.code()).isEqualTo("CLASS_NOT_OPEN"));
        assertThat(offering.getEnrolledCount()).isZero();
    }

    @Test
    @Transactional(propagation = Propagation.NOT_SUPPORTED)
    void aFailureOnTheSecondGradeAuditWriteRollsBackTheFirstWriteAndTheResult() {
        var fixture = transactions.execute(status -> {
            User admin = data.user(UserRole.TRAINING_ADMIN);
            Instructor teacher = data.instructor();
            ClassOffering offering = data.classWithStatus(ClassStatus.IN_PROGRESS, teacher, admin);
            Student student = data.student();
            Enrollment enrollment = enrolled(student, offering);
            return new AuditFixture(offering.getId(), enrollment.getId(), student.getId(),
                    student.getUser().getId(), teacher.getId(), actor(teacher.getUser()), admin.getId(),
                    offering.getCourse().getId());
        });
        assertThat(fixture).isNotNull();

        try {
            doThrow(new DataIntegrityViolationException("Injected second audit write failure"))
                    .when(gradeAudit).save(argThat(entry -> entry.getScoreType() == ScoreType.FINAL));
            UpdateResultsRequest request = new UpdateResultsRequest(0, List.of(
                    new ResultItemRequest(fixture.studentId(), BigDecimal.TEN, BigDecimal.TEN, null)));

            assertThatThrownBy(() -> results.updateResults(fixture.classId(), request, fixture.teacher()))
                    .isInstanceOf(DataIntegrityViolationException.class);
            transactions.executeWithoutResult(status -> {
                assertThat(assessments.findAllByClassOffering_Id(fixture.classId())).isEmpty();
                long logs = entityManager.createQuery(
                        "select count(g) from GradeAuditLog g where g.classOffering.id = :id", Long.class)
                        .setParameter("id", fixture.classId()).getSingleResult();
                assertThat(logs).isZero();
                assertThat(entityManager.find(ClassOffering.class, fixture.classId()).getGradingVersion()).isZero();
            });
        } finally {
            transactions.executeWithoutResult(status -> {
                entityManager.remove(entityManager.find(Enrollment.class, fixture.enrollmentId()));
                entityManager.remove(entityManager.find(ClassOffering.class, fixture.classId()));
                entityManager.remove(entityManager.find(Student.class, fixture.studentId()));
                entityManager.remove(entityManager.find(Instructor.class, fixture.teacherId()));
                entityManager.remove(entityManager.find(Course.class, fixture.courseId()));
                entityManager.remove(entityManager.find(User.class, fixture.studentUserId()));
                entityManager.remove(entityManager.find(User.class, fixture.teacher().id()));
                entityManager.remove(entityManager.find(User.class, fixture.adminId()));
            });
        }
    }

    private ClassOffering openClass(Instant deadline) {
        User admin = data.user(UserRole.TRAINING_ADMIN);
        ClassOffering offering = data.classWithStatus(ClassStatus.OPEN, data.instructor(), admin);
        offering.setCancelDeadline(deadline);
        return offering;
    }

    private Enrollment enrolled(Student student, ClassOffering offering) {
        Enrollment enrollment = data.enrollment(student, offering);
        offering.setEnrolledCount(1);
        entityManager.flush();
        return enrollment;
    }

    private static AuthenticatedUser actor(User account) {
        return new AuthenticatedUser(account.getId(), account.getUsername(), account.getFullName(), account.getRole());
    }

    private record AuditFixture(Long classId, Long enrollmentId, Long studentId, Long studentUserId,
            Long teacherId, AuthenticatedUser teacher, Long adminId, Long courseId) {
    }
}