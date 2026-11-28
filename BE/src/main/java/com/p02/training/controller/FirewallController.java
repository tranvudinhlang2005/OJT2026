package com.p02.training.controller;

import com.p02.training.common.ApiPaths;
import com.p02.training.service.FirewallService;
import com.p02.training.service.FirewallService.Event;
import com.p02.training.service.FirewallService.Overview;
import com.p02.training.service.FirewallService.Policy;
import com.p02.training.service.FirewallService.Rule;
import jakarta.validation.Valid;
import java.util.List;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping(ApiPaths.FIREWALL)
public class FirewallController {
    private final FirewallService firewall;

    public FirewallController(FirewallService firewall) {
        this.firewall = firewall;
    }

    @GetMapping("/overview")
    public Overview overview() {
        return firewall.overview();
    }

    @GetMapping("/events")
    public List<Event> events() {
        return firewall.events();
    }

    @GetMapping("/rules")
    public List<Rule> rules() {
        return firewall.rules();
    }

    @GetMapping("/policy")
    public Policy policy() {
        return firewall.policy();
    }

    @PutMapping("/policy")
    public Policy updatePolicy(@Valid @RequestBody Policy input) {
        return firewall.updatePolicy(input);
    }
}
